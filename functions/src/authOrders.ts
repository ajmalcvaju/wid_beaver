import * as crypto from "crypto";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import {
  onCall,
  onRequest,
  HttpsError,
  type CallableRequest,
} from "firebase-functions/v2/https";

const db = getFirestore();
const ADMIN_EMAILS = new Set(["admin@wildbeaver.in", "support@wildbeaver.in"]);

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function normalizePhone(countryCode: string, rawNumber: string): string {
  const cc = countryCode.replace(/\D/g, "") || "91";
  const digits = rawNumber.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return "";
  if (digits.startsWith(cc) && digits.length > 10) return `+${digits}`;
  return `+${cc}${digits}`;
}

function hashOtp(otp: string, salt: string): string {
  const secret = process.env.OTP_HASH_SECRET || process.env.WHATSAPP_ACCESS_TOKEN || "wb-otp-salt";
  return crypto
    .createHmac("sha256", secret)
    .update(`${salt}:${otp}`)
    .digest("hex");
}

async function assertAdmin(req: CallableRequest): Promise<{ uid: string; email: string }> {
  if (!req.auth) throw new HttpsError("unauthenticated", "Authentication required.");
  const email = (req.auth.token.email || "").toLowerCase();
  if (req.auth.token.admin === true || ADMIN_EMAILS.has(email)) {
    return { uid: req.auth.uid, email };
  }
  const userSnap = await db.doc(`users/${req.auth.uid}`).get();
  if (userSnap.exists && userSnap.data()?.role === "admin") {
    return { uid: req.auth.uid, email };
  }
  throw new HttpsError("permission-denied", "Admin privileges required.");
}

async function writeAuditLog(entry: {
  action: string;
  adminUid: string;
  targetId: string;
  targetType: "customer" | "order" | "payment";
  previousValue?: string;
  newValue?: string;
  remarks?: string;
}) {
  await db.collection("admin_audit_logs").add({
    ...entry,
    timestamp: new Date().toISOString(),
    serverTimestamp: FieldValue.serverTimestamp(),
  });
}

/** Send OTP via WhatsApp Business Cloud API using approved authentication template */
async function sendWhatsAppOtpTemplate(
  toE164: string,
  otpCode: string
): Promise<void> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName =
    process.env.WHATSAPP_OTP_TEMPLATE_NAME || "wildbeaver_otp_auth";
  const templateLang = process.env.WHATSAPP_OTP_TEMPLATE_LANG || "en_US";
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v21.0";

  if (!accessToken || !phoneNumberId) {
    throw new HttpsError(
      "failed-precondition",
      "WhatsApp Business API credentials are not configured on the server."
    );
  }

  const recipient = toE164.replace(/\D/g, "");
  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: recipient,
      type: "template",
      template: {
        name: templateName,
        language: { code: templateLang },
        components: [
          {
            type: "body",
            parameters: [{ type: "text", text: otpCode }],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: otpCode }],
          },
        ],
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new HttpsError(
      "unavailable",
      `WhatsApp OTP delivery failed: ${errText.slice(0, 200)}`
    );
  }
}

/** Send WhatsApp Order Status Notification matching `wildbeaver_order_update` */
async function sendWhatsAppOrderNotification(
  toE164: string,
  orderNumber: string,
  statusLabel: string,
  trackingUrl: string
): Promise<{ sent: boolean; error?: string }> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";
  const templateName =
    process.env.WHATSAPP_ORDER_TEMPLATE_NAME || "wildbeaver_order_update";
  const templateLang = process.env.WHATSAPP_ORDER_TEMPLATE_LANG || "en_US";
  const hasDynamicButton =
    (process.env.WHATSAPP_ORDER_BUTTON_DYNAMIC || "true").toLowerCase() !== "false";

  if (!accessToken || !phoneNumberId || !toE164) {
    return { sent: false, error: "WhatsApp API credentials or phone missing." };
  }

  const formattedStatus = statusLabel
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

  const components: Array<Record<string, unknown>> = [
    {
      type: "body",
      parameters: [
        { type: "text", text: orderNumber },
        { type: "text", text: formattedStatus },
        { type: "text", text: trackingUrl },
      ],
    },
  ];

  // Matches the Dynamic "Track Order" Visit Website button in wildbeaver_order_update
  if (hasDynamicButton) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [
        { type: "text", text: `?order=${encodeURIComponent(orderNumber)}` },
      ],
    });
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: toE164.replace(/\D/g, ""),
          type: "template",
          template: {
            name: templateName,
            language: { code: templateLang },
            components,
          },
        }),
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      return { sent: false, error: errText.slice(0, 180) };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, error: (err as Error).message };
  }
}

// 1. REQUEST WHATSAPP OTP (SIGNUP / LOGIN / CHANGE_PHONE)
export const requestWhatsAppOtp = onCall(async (req) => {
  const mode = String(req.data?.mode || "login") as
    | "signup"
    | "login"
    | "change_phone";
  const countryCode = String(req.data?.countryCode || "+91");
  const rawPhone = String(req.data?.phoneNumber || "");
  const normalizedPhone = normalizePhone(countryCode, rawPhone);

  if (!normalizedPhone || normalizedPhone.length < 9) {
    throw new HttpsError("invalid-argument", "Please enter a valid mobile number.");
  }

  if (mode === "change_phone" && !req.auth) {
    throw new HttpsError("unauthenticated", "Login required to change mobile number.");
  }

  // Check existing user by normalizedPhone
  const existingSnap = await db
    .collection("users")
    .where("normalizedPhone", "==", normalizedPhone)
    .limit(1)
    .get();
  const existingDoc = existingSnap.empty ? null : existingSnap.docs[0];

  if (mode === "signup" && existingDoc) {
    throw new HttpsError(
      "already-exists",
      "This mobile number is already registered. Please sign in instead."
    );
  }

  if (mode === "change_phone" && existingDoc && existingDoc.id !== req.auth?.uid) {
    throw new HttpsError(
      "already-exists",
      "This mobile number is already linked to another account."
    );
  }

  if (mode === "login") {
    if (!existingDoc) {
      throw new HttpsError(
        "not-found",
        "No account found with this mobile number. Please register first."
      );
    }
    if (existingDoc.data().accountStatus === "blocked") {
      throw new HttpsError(
        "permission-denied",
        `Your account has been suspended. ${
          existingDoc.data().blockedReason
            ? `Reason: ${existingDoc.data().blockedReason}`
            : "Please contact support@wildbeaver.in."
        }`
      );
    }
  }

  // Rate limiting & lockout check on otp_sessions/{normalizedPhone}
  const sessionRef = db.doc(`otp_sessions/${normalizedPhone.replace(/\+/g, "p")}`);
  const sessionSnap = await sessionRef.get();
  const nowMs = Date.now();

  if (sessionSnap.exists) {
    const s = sessionSnap.data()!;
    if (s.lockedUntil && nowMs < s.lockedUntil) {
      throw new HttpsError(
        "resource-exhausted",
        "Too many failed attempts. Please wait 15 minutes before trying again."
      );
    }
    if (s.lastSentAt && nowMs - s.lastSentAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (nowMs - s.lastSentAt)) / 1000
      );
      throw new HttpsError(
        "resource-exhausted",
        `Please wait ${waitSec}s before requesting another OTP.`
      );
    }
  }

  const otpCode = String(crypto.randomInt(100000, 999999));
  const salt = crypto.randomBytes(12).toString("hex");
  const otpHash = hashOtp(otpCode, salt);

  // Send OTP via WhatsApp Business Cloud API
  await sendWhatsAppOtpTemplate(normalizedPhone, otpCode);

  await sessionRef.set({
    normalizedPhone,
    mode,
    salt,
    otpHash,
    attempts: 0,
    used: false,
    expiresAt: nowMs + OTP_TTL_MS,
    lastSentAt: nowMs,
    lockedUntil: null,
    pendingProfile: mode === "signup" ? req.data?.profile || null : null,
    requestedByUid: req.auth?.uid || null,
  });

  return {
    sent: true,
    normalizedPhone,
    expiresInSeconds: OTP_TTL_MS / 1000,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
  };
});

// 2. VERIFY WHATSAPP OTP & ISSUE FIREBASE CUSTOM AUTH TOKEN
export const verifyWhatsAppOtp = onCall(async (req) => {
  const mode = String(req.data?.mode || "login") as
    | "signup"
    | "login"
    | "change_phone";
  const normalizedPhone = String(req.data?.normalizedPhone || "").trim();
  const code = String(req.data?.otp || "").replace(/\D/g, "");

  if (!normalizedPhone || code.length !== 6) {
    throw new HttpsError("invalid-argument", "Enter a valid 6-digit OTP.");
  }

  const sessionRef = db.doc(`otp_sessions/${normalizedPhone.replace(/\+/g, "p")}`);
  const snap = await sessionRef.get();
  if (!snap.exists) {
    throw new HttpsError("not-found", "OTP session not found. Please request a new code.");
  }

  const session = snap.data()!;
  const nowMs = Date.now();

  if (session.used) {
    throw new HttpsError("failed-precondition", "This OTP has already been used.");
  }
  if (session.lockedUntil && nowMs < session.lockedUntil) {
    throw new HttpsError(
      "resource-exhausted",
      "Account temporarily locked due to repeated invalid OTP attempts."
    );
  }
  if (nowMs > session.expiresAt) {
    throw new HttpsError("deadline-exceeded", "OTP has expired. Please request a new code.");
  }

  const expectedBuf = Buffer.from(session.otpHash, "hex");
  const actualBuf = Buffer.from(hashOtp(code, session.salt), "hex");
  const match =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!match) {
    const nextAttempts = (session.attempts || 0) + 1;
    await sessionRef.update({
      attempts: nextAttempts,
      ...(nextAttempts >= OTP_MAX_ATTEMPTS
        ? { lockedUntil: nowMs + OTP_LOCKOUT_MS }
        : {}),
    });
    throw new HttpsError(
      "invalid-argument",
      nextAttempts >= OTP_MAX_ATTEMPTS
        ? "Maximum attempts exceeded. Locked for 15 minutes."
        : `Invalid OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`
    );
  }

  // Mark OTP used immediately (prevents replay attacks)
  await sessionRef.update({ used: true, verifiedAt: nowMs });

  const adminAuth = getAuth();
  const nowIso = new Date().toISOString();

  if (mode === "change_phone") {
    if (!req.auth) throw new HttpsError("unauthenticated", "Authentication required.");
    const uid = req.auth.uid;
    await adminAuth.updateUser(uid, { phoneNumber: normalizedPhone }).catch(() => {});
    await db.doc(`users/${uid}`).set(
      {
        phone: normalizedPhone,
        normalizedPhone,
        phoneVerified: true,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return { verified: true, normalizedPhone };
  }

  if (mode === "signup") {
    const p = session.pendingProfile || req.data?.profile || {};
    const fullName = String(p.fullName || "WildBeaver Member").trim();
    const email = String(p.email || "").trim().toLowerCase();

    const createdUser = await adminAuth.createUser({
      phoneNumber: normalizedPhone,
      displayName: fullName,
      ...(email ? { email } : {}),
    });

    const profileDoc = {
      uid: createdUser.uid,
      displayName: fullName,
      phone: normalizedPhone,
      normalizedPhone,
      phoneVerified: true,
      email,
      emailVerified: false,
      gender: String(p.gender || ""),
      dateOfBirth: String(p.dateOfBirth || ""),
      addressLine: String(p.addressLine || ""),
      city: String(p.city || ""),
      state: String(p.state || ""),
      pinCode: String(p.pinCode || ""),
      country: String(p.country || "India"),
      role: "customer",
      accountStatus: "active",
      addresses: p.addressLine
        ? [
            {
              id: `addr-${Date.now()}`,
              label: "Primary",
              fullName,
              phone: normalizedPhone,
              email,
              line1: String(p.addressLine),
              city: String(p.city || ""),
              state: String(p.state || ""),
              postalCode: String(p.pinCode || ""),
              country: String(p.country || "India"),
            },
          ]
        : [],
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    };

    await db.doc(`users/${createdUser.uid}`).set(profileDoc);
    const customToken = await adminAuth.createCustomToken(createdUser.uid);
    return { verified: true, customToken, profile: profileDoc };
  }

  // LOGIN flow
  const userSnap = await db
    .collection("users")
    .where("normalizedPhone", "==", normalizedPhone)
    .limit(1)
    .get();
  if (userSnap.empty) {
    throw new HttpsError("not-found", "Customer account not found.");
  }

  const userDoc = userSnap.docs[0];
  const userData = userDoc.data();
  if (userData.accountStatus === "blocked") {
    throw new HttpsError("permission-denied", "Account is currently blocked.");
  }

  await userDoc.ref.update({ lastLoginAt: nowIso });
  const customToken = await adminAuth.createCustomToken(userDoc.id);
  return { verified: true, customToken, profile: { uid: userDoc.id, ...userData } };
});

// 3. ADMIN CUSTOMER BLOCK / UNBLOCK / PERMANENT DELETE (WITH ANONYMIZATION)
export const adminManageCustomer = onCall(async (req) => {
  const admin = await assertAdmin(req);
  const targetUid = String(req.data?.uid || "").trim();
  const action = String(req.data?.action || "").trim();
  const reason = String(req.data?.reason || "").trim();

  if (!targetUid) throw new HttpsError("invalid-argument", "Customer UID required.");
  const userRef = db.doc(`users/${targetUid}`);
  const snap = await userRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Customer not found.");

  const existing = snap.data()!;
  const nowIso = new Date().toISOString();
  const adminAuth = getAuth();

  if (action === "block") {
    await userRef.update({
      accountStatus: "blocked",
      blockedReason: reason || "Blocked by administrator",
      blockedAt: nowIso,
      updatedAt: nowIso,
    });
    await adminAuth.revokeRefreshTokens(targetUid).catch(() => {});
    await adminAuth.updateUser(targetUid, { disabled: true }).catch(() => {});
    await writeAuditLog({
      action: "customer_blocked",
      adminUid: admin.uid,
      targetId: targetUid,
      targetType: "customer",
      previousValue: existing.accountStatus || "active",
      newValue: "blocked",
      remarks: reason,
    });
    return { status: "blocked" };
  }

  if (action === "unblock") {
    await userRef.update({
      accountStatus: "active",
      blockedReason: "",
      blockedAt: "",
      updatedAt: nowIso,
    });
    await adminAuth.updateUser(targetUid, { disabled: false }).catch(() => {});
    await writeAuditLog({
      action: "customer_unblocked",
      adminUid: admin.uid,
      targetId: targetUid,
      targetType: "customer",
      previousValue: existing.accountStatus || "blocked",
      newValue: "active",
      remarks: reason || "Account unblocked",
    });
    return { status: "active" };
  }

  if (action === "delete") {
    // Delete Firebase Auth account & active sessions
    await adminAuth.deleteUser(targetUid).catch(() => {});

    // Anonymize personal data in users/{uid} while preserving historical order/payment financial records
    await userRef.update({
      displayName: "[Deleted Customer]",
      email: "",
      phone: "",
      normalizedPhone: "",
      addressLine: "",
      city: "",
      state: "",
      pinCode: "",
      addresses: [],
      accountStatus: "deleted",
      updatedAt: nowIso,
    });

    // Anonymize PII on historical orders while retaining invoice totals & items
    const ordersSnap = await db
      .collection("orders")
      .where("userId", "==", targetUid)
      .get();
    const batch = db.batch();
    ordersSnap.docs.forEach((docSnap) => {
      batch.update(docSnap.ref, {
        "shippingAddress.fullName": "[Deleted Customer]",
        "shippingAddress.email": "",
        "shippingAddress.phone": "",
      });
    });
    await batch.commit();

    await writeAuditLog({
      action: "customer_deleted",
      adminUid: admin.uid,
      targetId: targetUid,
      targetType: "customer",
      previousValue: existing.accountStatus || "active",
      newValue: "deleted",
      remarks: reason || "Permanent deletion & PII anonymization",
    });
    return { deleted: true };
  }

  throw new HttpsError("invalid-argument", "Unsupported customer action.");
});

// 4. ADMIN ORDER STATUS UPDATE + AUDIT LOG + WHATSAPP NOTIFICATION
export const adminUpdateOrderStatus = onCall(async (req) => {
  const admin = await assertAdmin(req);
  const orderId = String(req.data?.orderId || "").trim();
  const newStatus = String(req.data?.status || "").trim();
  const remarks = String(req.data?.remarks || "").trim();
  const trackingNumber =
    req.data?.trackingNumber !== undefined
      ? String(req.data.trackingNumber).trim()
      : undefined;
  const shippingCarrier =
    req.data?.shippingCarrier !== undefined
      ? String(req.data.shippingCarrier).trim()
      : undefined;
  const estimatedDeliveryDate =
    req.data?.estimatedDeliveryDate !== undefined
      ? String(req.data.estimatedDeliveryDate).trim()
      : undefined;

  if (!orderId || !newStatus) {
    throw new HttpsError("invalid-argument", "orderId and status are required.");
  }

  const orderRef = db.doc(`orders/${orderId}`);
  const snap = await orderRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Order not found.");

  const order = snap.data()!;
  const previousStatus = order.status || "pending";
  const nowIso = new Date().toISOString();

  const historyEntry = {
    previousStatus,
    newStatus,
    changedBy: admin.email || admin.uid,
    changedAt: nowIso,
    remarks,
  };

  // IMPORTANT: Never auto-modify paymentStatus when changing order status!
  await orderRef.update({
    status: newStatus,
    statusHistory: FieldValue.arrayUnion(historyEntry),
    ...(trackingNumber !== undefined ? { trackingNumber } : {}),
    ...(shippingCarrier !== undefined ? { shippingCarrier } : {}),
    ...(estimatedDeliveryDate !== undefined ? { estimatedDeliveryDate } : {}),
    updatedAt: nowIso,
  });

  await writeAuditLog({
    action: "order_status_changed",
    adminUid: admin.uid,
    targetId: orderId,
    targetType: "order",
    previousValue: previousStatus,
    newValue: newStatus,
    remarks,
  });

  // Trigger WhatsApp notification if explicitly requested by admin OR enabled globally in settings
  const explicitSend = req.data?.sendWhatsApp;
  const customTrackingUrl = String(req.data?.customTrackingUrl || "").trim();
  const settingsSnap = await db.doc("settings/storefront").get();
  const waSettings = settingsSnap.data()?.whatsappNotifications;
  const shouldSendWhatsApp =
    explicitSend === true || (explicitSend !== false && Boolean(waSettings?.enabled));

  let whatsappSent = false;
  let whatsappError: string | undefined;

  if (shouldSendWhatsApp && order.shippingAddress?.phone) {
    const siteUrl = process.env.SITE_URL || "https://wildbeaver.in";
    const orderNo = order.orderNumber || orderId;
    const trackingLink =
      customTrackingUrl ||
      `${siteUrl}/track-order?order=${encodeURIComponent(orderNo)}`;
    const waResult = await sendWhatsAppOrderNotification(
      order.shippingAddress.phone,
      orderNo,
      newStatus,
      trackingLink
    );
    whatsappSent = waResult.sent;
    whatsappError = waResult.error;
  }

  return { updated: true, status: newStatus, historyEntry, whatsappSent, whatsappError };
});

// 5. ADMIN MANUAL PAYMENT / REFUND UPDATE (INDEPENDENT OF ORDER STATUS)
export const adminUpdatePaymentStatus = onCall(async (req) => {
  const admin = await assertAdmin(req);
  const paymentId = String(req.data?.paymentId || "").trim();
  const paymentStatus = String(req.data?.paymentStatus || "").trim();
  const amountPaid =
    req.data?.amountPaid !== undefined ? Number(req.data.amountPaid) : undefined;
  const refundAmount =
    req.data?.refundAmount !== undefined ? Number(req.data.refundAmount) : undefined;
  const remarks = String(req.data?.remarks || "").trim();

  if (!paymentId || !paymentStatus) {
    throw new HttpsError("invalid-argument", "paymentId and paymentStatus required.");
  }

  const payRef = db.doc(`payments/${paymentId}`);
  const snap = await payRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Payment record not found.");

  const existing = snap.data()!;
  const nowIso = new Date().toISOString();

  await payRef.update({
    paymentStatus,
    ...(amountPaid !== undefined ? { amountPaid } : {}),
    ...(refundAmount !== undefined ? { refundAmount } : {}),
    ...(remarks ? { notes: remarks } : {}),
    updatedAt: nowIso,
  });

  // Sync ONLY payment fields on the linked order (never alter order.status)
  if (existing.orderId) {
    const orderRef = db.doc(`orders/${existing.orderId}`);
    const orderSnap = await orderRef.get();
    if (orderSnap.exists) {
      const total = Number(orderSnap.data()?.total || existing.amount || 0);
      const paidVal = amountPaid ?? existing.amountPaid ?? 0;
      await orderRef.update({
        paymentStatus,
        amountPaid: paidVal,
        amountPending: Math.max(0, total - paidVal),
        ...(refundAmount !== undefined ? { refundAmount } : {}),
        updatedAt: nowIso,
      });
    }
  }

  await writeAuditLog({
    action:
      paymentStatus === "refunded" || paymentStatus === "partially_refunded"
        ? "refund_processed"
        : "payment_updated",
    adminUid: admin.uid,
    targetId: paymentId,
    targetType: "payment",
    previousValue: existing.paymentStatus,
    newValue: paymentStatus,
    remarks,
  });

  return { updated: true, paymentStatus };
});

// 6. IDEMPOTENT PAYMENT GATEWAY WEBHOOK (RAZORPAY / STRIPE COMPATIBLE)
export const paymentGatewayWebhook = onRequest(async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).send("Method Not Allowed");
    return;
  }

  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  const signature = String(req.headers["x-razorpay-signature"] || req.headers["x-webhook-signature"] || "");
  if (webhookSecret) {
    const expected = crypto
      .createHmac("sha256", webhookSecret)
      .update(JSON.stringify(req.body))
      .digest("hex");
    if (signature !== expected) {
      res.status(401).send("Invalid webhook signature");
      return;
    }
  }

  const eventId = String(req.body?.eventId || req.body?.payload?.payment?.entity?.id || "");
  const orderId = String(req.body?.orderId || req.body?.payload?.payment?.entity?.notes?.orderId || "");
  const gatewayStatus = String(req.body?.status || "successful");
  const amount = Number(req.body?.amount || 0);

  if (!eventId || !orderId) {
    res.status(400).json({ error: "Missing eventId or orderId" });
    return;
  }

  // Idempotency check: never duplicate payment records for the same gateway eventId
  const payRef = db.doc(`payments/wh_${eventId}`);
  const existing = await payRef.get();
  if (existing.exists) {
    res.status(200).json({ received: true, idempotent: true });
    return;
  }

  const nowIso = new Date().toISOString();
  await payRef.set({
    paymentId: `wh_${eventId}`,
    orderId,
    transactionId: eventId,
    gatewayReference: eventId,
    paymentMethod: "online",
    paymentGateway: "Gateway Webhook",
    amount,
    amountPaid: gatewayStatus === "successful" ? amount : 0,
    refundAmount: 0,
    currency: "INR",
    paymentStatus: gatewayStatus,
    paymentDate: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  res.status(200).json({ received: true });
});

// ---------------------------------------------------------------------------
// 7. ADMIN: SIGNED CLOUDINARY UPLOAD FOR WHATSAPP PROMO BANNERS
// ---------------------------------------------------------------------------
export const generatePromoUploadSignature = onCall(async (req) => {
  await assertAdmin(req);

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new HttpsError(
      "failed-precondition",
      "Cloudinary credentials are not configured on the server."
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "ecommerce/whatsapp-promos/images";
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
  const signature = crypto
    .createHash("sha1")
    .update(paramsToSign + apiSecret)
    .digest("hex");

  return {
    cloudName,
    apiKey,
    timestamp,
    folder,
    signature,
  };
});

// ---------------------------------------------------------------------------
// 8. ADMIN: SEND CUSTOM WHATSAPP PROMO CAMPAIGN (WITH IMAGE UPLOAD)
// ---------------------------------------------------------------------------
export const adminSendWhatsAppPromo = onCall(async (req) => {
  const admin = await assertAdmin(req);

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";
  const templateName =
    process.env.WHATSAPP_PROMO_TEMPLATE_NAME || "wildbeaver_promo_offer";
  const templateLang = process.env.WHATSAPP_PROMO_TEMPLATE_LANG || "en_US";

  if (!accessToken || !phoneNumberId) {
    throw new HttpsError(
      "failed-precondition",
      "WhatsApp Business API credentials are not configured on the server."
    );
  }

  const imageUrl = String(req.data?.imageUrl || "").trim();
  const message = String(req.data?.message || "").trim();
  const offerDetails = String(req.data?.offerDetails || "").trim();
  const couponCode = String(req.data?.couponCode || "").trim();
  const audience = String(req.data?.audience || "all");
  const selectedCustomerIds: string[] = Array.isArray(req.data?.customerIds)
    ? req.data.customerIds.map(String)
    : [];
  const testPhone = String(req.data?.testPhone || "").trim();

  if (!message || !offerDetails || !couponCode) {
    throw new HttpsError(
      "invalid-argument",
      "Promo message, offer details, and coupon code are required."
    );
  }

  type Recipient = { name: string; phone: string; uid?: string };
  const recipients: Recipient[] = [];

  if (testPhone) {
    const normalized = normalizePhone("+91", testPhone);
    if (!normalized) {
      throw new HttpsError("invalid-argument", "Invalid test phone number.");
    }
    recipients.push({ name: "Test Customer", phone: normalized });
  } else {
    const usersSnap = await db.collection("users").get();
    const orderCounts = new Map<string, number>();

    if (audience === "repeat" || audience === "with_orders") {
      const ordersSnap = await db.collection("orders").get();
      ordersSnap.forEach((docSnap) => {
        const uid = String(docSnap.data()?.userId || "");
        if (uid) orderCounts.set(uid, (orderCounts.get(uid) || 0) + 1);
      });
    }

    usersSnap.forEach((docSnap) => {
      const u = docSnap.data();
      if (u.role === "admin") return;
      if (u.accountStatus === "blocked" || u.accountStatus === "deleted") return;
      const phone = String(u.phone || "").trim();
      if (!phone) return;

      if (audience === "selected" && !selectedCustomerIds.includes(docSnap.id)) {
        return;
      }
      if (audience === "with_orders" && (orderCounts.get(docSnap.id) || 0) < 1) {
        return;
      }
      if (audience === "repeat" && (orderCounts.get(docSnap.id) || 0) < 2) {
        return;
      }

      recipients.push({
        uid: docSnap.id,
        name: String(u.displayName || u.name || "Friend").split(" ")[0] || "Friend",
        phone,
      });
    });
  }

  if (recipients.length === 0) {
    throw new HttpsError(
      "failed-precondition",
      "No eligible customers with WhatsApp phone numbers matched your audience."
    );
  }

  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  let sentCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  for (const recipient of recipients) {
    const components: Array<Record<string, unknown>> = [];
    if (imageUrl && imageUrl.startsWith("http")) {
      components.push({
        type: "header",
        parameters: [{ type: "image", image: { link: imageUrl } }],
      });
    }
    components.push({
      type: "body",
      parameters: [
        { type: "text", text: recipient.name },
        { type: "text", text: message },
        { type: "text", text: offerDetails },
        { type: "text", text: couponCode },
      ],
    });

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipient.phone.replace(/\D/g, ""),
          type: "template",
          template: {
            name: templateName,
            language: { code: templateLang },
            components,
          },
        }),
      });
      if (res.ok) {
        sentCount += 1;
      } else {
        failedCount += 1;
        const txt = await res.text();
        if (errors.length < 5) {
          errors.push(`${recipient.phone}: ${txt.slice(0, 140)}`);
        }
      }
    } catch (err) {
      failedCount += 1;
      if (errors.length < 5) {
        errors.push(`${recipient.phone}: ${(err as Error).message}`);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const campaignRef = await db.collection("whatsapp_campaigns").add({
    imageUrl: imageUrl || null,
    message,
    offerDetails,
    couponCode,
    audience: testPhone ? "test" : audience,
    testPhone: testPhone || null,
    totalTargeted: recipients.length,
    sentCount,
    failedCount,
    createdBy: admin.email || admin.uid,
    createdAt: nowIso,
    serverTimestamp: FieldValue.serverTimestamp(),
  });

  await writeAuditLog({
    action: "WHATSAPP_PROMO_SENT",
    adminUid: admin.uid,
    targetId: campaignRef.id,
    targetType: "customer",
    newValue: `Sent ${sentCount}/${recipients.length} (${couponCode})`,
    remarks: testPhone ? `Test send to ${testPhone}` : `Audience: ${audience}`,
  });

  return {
    campaignId: campaignRef.id,
    totalTargeted: recipients.length,
    sentCount,
    failedCount,
    errors,
  };
});
