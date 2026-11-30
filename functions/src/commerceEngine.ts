import * as crypto from "crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import {
  onCall,
  onRequest,
  HttpsError,
  type CallableRequest,
} from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";

const db = getFirestore();
const ADMIN_EMAILS = new Set(["admin@wildbeaver.in", "support@wildbeaver.in"]);

// ---------------------------------------------------------------------------
// 1. STRICT ORDER LIFECYCLE STATE MACHINE
// ---------------------------------------------------------------------------
export const VALID_ORDER_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "payment_failed", "cancelled", "cancellation_requested"],
  payment_failed: ["confirmed", "cancelled"],
  confirmed: ["processing", "packed", "cancelled", "cancellation_requested"],
  processing: ["packed", "shipped", "cancelled", "cancellation_requested"],
  packed: ["shipped", "cancelled", "cancellation_requested"],
  shipped: ["out_for_delivery", "delivered", "delivery_failed", "rto_initiated"],
  out_for_delivery: ["delivered", "delivery_failed", "rto_initiated"],
  delivery_failed: ["out_for_delivery", "delivered", "rto_initiated", "cancelled"],
  rto_initiated: ["rto_delivered"],
  rto_delivered: ["refunded", "partially_refunded", "cancelled"],
  delivered: ["return_requested", "partially_refunded", "refunded"],
  cancellation_requested: ["cancelled", "confirmed", "processing"],
  cancelled: ["refunded", "partially_refunded"],
  return_requested: ["return_approved", "return_rejected"],
  return_approved: ["pickup_scheduled", "return_received", "refunded"],
  return_rejected: ["delivered"],
  pickup_scheduled: ["return_in_transit", "return_received"],
  return_in_transit: ["return_received"],
  return_received: ["returned", "refunded", "partially_refunded"],
  returned: ["refunded", "partially_refunded"],
  partially_refunded: ["refunded"],
  refunded: [],
};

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

async function emitBusinessEvent(event: {
  eventType: string;
  entityId: string;
  entityType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
}) {
  const ref = db.doc(`business_events/${event.idempotencyKey}`);
  const existing = await ref.get();
  if (existing.exists) return;
  await ref.set({
    ...event,
    status: "recorded",
    createdAt: new Date().toISOString(),
    serverTimestamp: FieldValue.serverTimestamp(),
  });
}

async function enqueueWhatsAppNotification(params: {
  idempotencyKey: string;
  eventType: string;
  recipientPhone: string;
  templateName: string;
  templateLang?: string;
  components: Array<Record<string, unknown>>;
  orderId?: string;
  isMarketing?: boolean;
}) {
  if (!params.recipientPhone) return;
  const queueRef = db.doc(`notification_queue/${params.idempotencyKey}`);
  const existing = await queueRef.get();
  if (existing.exists) return; // Idempotent: prevent duplicate notifications

  const nowIso = new Date().toISOString();
  await queueRef.set({
    ...params,
    channel: "whatsapp",
    status: "queued",
    attempts: 0,
    nextAttemptAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
}

// ---------------------------------------------------------------------------
// 2. INDIAN PIN CODE SERVICEABILITY (SHIPROCKET / DELHIVERY / FALLBACK)
// ---------------------------------------------------------------------------
function evaluateIndianPinFallback(
  pinCode: string,
  subtotal: number,
  settings: Record<string, unknown>
) {
  const clean = pinCode.replace(/\D/g, "");
  if (!/^[1-9][0-9]{5}$/.test(clean)) {
    return {
      serviceable: false,
      pinCode: clean,
      codAvailable: false,
      estimatedDays: 0,
      estimatedDeliveryDate: "",
      shippingCharge: 0,
      codCharge: 0,
      courierName: "Unavailable",
      message: "Please enter a valid 6-digit Indian PIN code.",
    };
  }

  const firstDigit = clean[0];
  const isKerala = clean.startsWith("67") || clean.startsWith("68") || clean.startsWith("69");
  const isSouthOrMetro = ["1", "4", "5", "6"].includes(firstDigit);
  const estimatedDays = isKerala ? 2 : isSouthOrMetro ? 4 : 6;

  const eta = new Date();
  eta.setDate(eta.getDate() + estimatedDays);

  const freeThreshold = Number(settings.freeShippingThreshold ?? 999);
  const flatRate = Number(settings.flatShippingRate ?? 99);
  const codEnabled = settings.codEnabled !== false;
  const codCharge = codEnabled ? Number(settings.codCharge ?? 49) : 0;
  const shippingCharge = subtotal >= freeThreshold ? 0 : flatRate;

  return {
    serviceable: true,
    pinCode: clean,
    codAvailable: codEnabled,
    estimatedDays,
    estimatedDeliveryDate: eta.toISOString().split("T")[0],
    shippingCharge,
    codCharge,
    courierName: isKerala ? "WildBeaver Express / Delhivery" : "Delhivery / Shiprocket",
    message: `Delivery in ${estimatedDays}-${estimatedDays + 1} business days`,
  };
}

export const checkPinServiceability = onCall(async (req) => {
  const pinCode = String(req.data?.pinCode || "").replace(/\D/g, "");
  const subtotal = Math.max(0, Number(req.data?.subtotal || 0));

  const settingsSnap = await db.doc("settings/storefront").get();
  const settings = settingsSnap.data() || {};

  // Delhivery Live API check when DELHIVERY_TOKEN is configured
  const delhiveryToken = process.env.DELHIVERY_TOKEN;
  if (delhiveryToken && /^[1-9][0-9]{5}$/.test(pinCode)) {
    try {
      const res = await fetch(
        `https://track.delhivery.com/c/api/pin-codes/json/?filter_codes=${pinCode}`,
        { headers: { Authorization: `Token ${delhiveryToken}` } }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          delivery_codes?: Array<{
            postal_code?: {
              cod?: string;
              pre_paid?: string;
              city?: string;
              state_code?: string;
            };
          }>;
        };
        const record = json.delivery_codes?.[0]?.postal_code;
        if (!record || record.pre_paid !== "Y") {
          return {
            serviceable: false,
            pinCode,
            codAvailable: false,
            estimatedDays: 0,
            estimatedDeliveryDate: "",
            shippingCharge: 0,
            codCharge: 0,
            courierName: "Delhivery",
            message: `Sorry, PIN ${pinCode} is currently not serviceable.`,
          };
        }
        const fallback = evaluateIndianPinFallback(pinCode, subtotal, settings);
        return {
          ...fallback,
          city: record.city,
          state: record.state_code,
          codAvailable: record.cod === "Y" && settings.codEnabled !== false,
          courierName: "Delhivery",
        };
      }
    } catch {
      // Fall through to configurable fallback serviceability
    }
  }

  return evaluateIndianPinFallback(pinCode, subtotal, settings);
});

// ---------------------------------------------------------------------------
// 3. ATOMIC SERVER-SIDE CHECKOUT, INVENTORY RESERVATION & PAYMENT GATEWAY
// ---------------------------------------------------------------------------
export const createCheckoutOrder = onCall(async (req) => {
  const uid = req.auth?.uid || "guest";
  const idempotencyKey =
    String(req.data?.idempotencyKey || "").trim() || `chk_${Date.now()}_${uid}`;

  // Idempotency: return existing order if already processed
  const existingOrderSnap = await db
    .collection("orders")
    .where("idempotencyKey", "==", idempotencyKey)
    .limit(1)
    .get();
  if (!existingOrderSnap.empty) {
    const docData = existingOrderSnap.docs[0].data();
    return { order: docData, idempotent: true };
  }

  // Enforce blocked customer server-side
  if (uid !== "guest") {
    const userSnap = await db.doc(`users/${uid}`).get();
    if (userSnap.exists && userSnap.data()?.accountStatus === "blocked") {
      throw new HttpsError(
        "permission-denied",
        "Your account is blocked and cannot place new orders."
      );
    }
  }

  const rawItems: Array<{ productId: string; variantId: string; quantity: number }> =
    Array.isArray(req.data?.items) ? req.data.items : [];
  if (rawItems.length === 0) {
    throw new HttpsError("invalid-argument", "Cart is empty.");
  }

  const shippingAddress = req.data?.shippingAddress || {};
  const pinCode = String(shippingAddress.postalCode || "").replace(/\D/g, "");
  const paymentMethod: "cod" | "online" =
    req.data?.paymentMethod === "online" ? "online" : "cod";
  const couponCode = String(req.data?.couponCode || "").trim().toUpperCase();

  const settingsSnap = await db.doc("settings/storefront").get();
  const settings = settingsSnap.data() || {};

  // Validate PIN serviceability server-side
  const serviceability = evaluateIndianPinFallback(pinCode, 0, settings);
  if (!serviceability.serviceable) {
    throw new HttpsError(
      "failed-precondition",
      serviceability.message || "Delivery PIN code is not serviceable."
    );
  }
  if (paymentMethod === "cod" && !serviceability.codAvailable) {
    throw new HttpsError(
      "failed-precondition",
      "Cash on Delivery is not available for this PIN code."
    );
  }

  // Atomic transaction: re-price from Firestore, reserve variant stock, generate sequential invoice #
  const nowIso = new Date().toISOString();
  const reservationMinutes = Number(settings.reservationMinutes ?? 15);
  const reservationExpiresAt = new Date(
    Date.now() + reservationMinutes * 60 * 1000
  ).toISOString();

  const txResult = await db.runTransaction(async (tx) => {
    const verifiedItems: Array<Record<string, unknown>> = [];
    let subtotal = 0;

    // 1. Read & verify every product & variant from Firestore (NEVER trust client prices!)
    const productReads = new Map<string, FirebaseFirestore.DocumentSnapshot>();
    for (const item of rawItems) {
      const pid = String(item.productId || "");
      if (!productReads.has(pid)) {
        const snap = await tx.get(db.doc(`products/${pid}`));
        productReads.set(pid, snap);
      }
    }

    const counterRef = db.doc("store_counters/invoice");
    const counterSnap = await tx.get(counterRef);
    const nextInvoiceSeq = Number(counterSnap.data()?.seq || 0) + 1;

    const updatedProductVariants = new Map<string, Array<Record<string, unknown>>>();

    for (const item of rawItems) {
      const qty = Math.max(1, Math.min(20, Math.floor(Number(item.quantity || 1))));
      const pSnap = productReads.get(item.productId);
      if (!pSnap || !pSnap.exists) {
        throw new HttpsError("not-found", `Product ${item.productId} is no longer available.`);
      }
      const prod = pSnap.data()!;
      const variants: Array<Record<string, unknown>> =
        updatedProductVariants.get(item.productId) ||
        JSON.parse(JSON.stringify(prod.variants || []));

      const vIdx = variants.findIndex((v) => v.id === item.variantId);
      if (vIdx < 0) {
        throw new HttpsError("not-found", `Selected size for ${prod.name} is unavailable.`);
      }

      const variant = variants[vIdx];
      const available = Number(variant.inventory ?? 0);
      if (available < qty) {
        throw new HttpsError(
          "failed-precondition",
          `Only ${available} left for ${prod.name} (Size ${variant.size}). Please update your cart.`
        );
      }

      // Reserve stock atomically
      const newAvailable = available - qty;
      variant.inventory = newAvailable;
      if (paymentMethod === "cod") {
        variant.committedStock = Number(variant.committedStock ?? 0) + qty;
      } else {
        variant.reservedStock = Number(variant.reservedStock ?? 0) + qty;
      }
      variants[vIdx] = variant;
      updatedProductVariants.set(item.productId, variants);

      const unitPrice = Number(variant.price ?? prod.price ?? 0);
      subtotal += unitPrice * qty;

      verifiedItems.push({
        productId: prod.id || pSnap.id,
        slug: prod.slug,
        name: prod.name,
        subtitle: prod.subtitle || "",
        image: (prod.images && prod.images[0]) || "",
        variantId: variant.id,
        size: variant.size,
        color: variant.color,
        sku: variant.sku,
        price: unitPrice,
        quantity: qty,
      });
    }

    // 2. Validate Coupon server-side
    let discount = 0;
    let appliedCoupon: string | undefined;
    if (couponCode) {
      const couponSnap = await db
        .collection("coupons")
        .where("code", "==", couponCode)
        .where("active", "==", true)
        .limit(1)
        .get();
      if (!couponSnap.empty) {
        const cpn = couponSnap.docs[0].data();
        const minOrder = Number(cpn.minOrderAmount || 0);
        if (subtotal >= minOrder) {
          discount =
            cpn.type === "percentage"
              ? Math.round((subtotal * Number(cpn.value || 0)) / 100)
              : Number(cpn.value || 0);
          discount = Math.min(subtotal, Math.max(0, discount));
          appliedCoupon = couponCode;
        }
      }
    }

    // 3. Calculate Shipping, COD fee, and Indian GST Breakdown (tax-inclusive MRP model)
    const freeThreshold = Number(settings.freeShippingThreshold ?? 999);
    const flatRate = Number(settings.flatShippingRate ?? 99);
    const shippingCost = subtotal - discount >= freeThreshold ? 0 : flatRate;
    const codCharge = paymentMethod === "cod" ? Number(settings.codCharge ?? 0) : 0;
    const total = Math.max(0, subtotal - discount + shippingCost + codCharge);

    const gstRate = subtotal <= 1000 ? Number(settings.gstRateLow ?? 5) : Number(settings.gstRateHigh ?? 12);
    const taxableValue = Number(((subtotal - discount) / (1 + gstRate / 100)).toFixed(2));
    const totalTax = Number((subtotal - discount - taxableValue).toFixed(2));
    const isIntraState =
      String(shippingAddress.state || "").trim().toLowerCase() ===
      String(settings.businessState || "Kerala").trim().toLowerCase();
    const cgst = isIntraState ? Number((totalTax / 2).toFixed(2)) : 0;
    const sgst = isIntraState ? Number((totalTax / 2).toFixed(2)) : 0;
    const igst = isIntraState ? 0 : totalTax;

    const year = new Date().getFullYear();
    const invoiceNumber = `WB-INV-${year}-${String(nextInvoiceSeq).padStart(4, "0")}`;
    const orderNumber = `WB-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const orderId = `ord-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    // 4. Write updated product stocks + movements + reservations
    for (const [pid, variants] of updatedProductVariants.entries()) {
      tx.update(db.doc(`products/${pid}`), {
        variants,
        updatedAt: nowIso,
      });
    }

    for (const vi of verifiedItems) {
      const mvRef = db.collection("inventory_movements").doc();
      tx.set(mvRef, {
        productId: vi.productId,
        productName: vi.name,
        variantId: vi.variantId,
        sku: vi.sku,
        size: vi.size,
        type: paymentMethod === "cod" ? "order_confirmed" : "order_reserved",
        quantityDelta: -Number(vi.quantity),
        orderId,
        reason: paymentMethod === "cod" ? "COD order confirmed" : "Online checkout reservation",
        actorUid: uid,
        createdAt: nowIso,
      });
    }

    if (paymentMethod === "online") {
      tx.set(db.doc(`inventory_reservations/${orderId}`), {
        orderId,
        items: verifiedItems.map((v) => ({
          productId: v.productId,
          variantId: v.variantId,
          quantity: v.quantity,
        })),
        status: "active",
        expiresAt: reservationExpiresAt,
        createdAt: nowIso,
      });
    }

    tx.set(counterRef, { seq: nextInvoiceSeq, updatedAt: nowIso }, { merge: true });

    const orderDoc = {
      id: orderId,
      orderNumber,
      invoiceNumber,
      userId: uid,
      items: verifiedItems,
      shippingAddress: {
        ...shippingAddress,
        postalCode: pinCode,
        country: "India",
      },
      subtotal,
      discount,
      ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
      shippingCost,
      codCharge,
      tax: totalTax,
      cgst,
      sgst,
      igst,
      total,
      amountPaid: 0, // NEVER mark paid before verified gateway response!
      amountPending: total,
      refundAmount: 0,
      paymentMethod,
      paymentGateway:
        paymentMethod === "cod"
          ? "Cash on Delivery"
          : String(settings.paymentProvider || "razorpay").toUpperCase(),
      paymentStatus: "pending",
      status: paymentMethod === "cod" ? "confirmed" : "pending",
      statusHistory: [
        {
          previousStatus: "none",
          newStatus: paymentMethod === "cod" ? "confirmed" : "pending",
          changedBy: "system",
          changedAt: nowIso,
          remarks:
            paymentMethod === "cod"
              ? "COD order confirmed & stock committed"
              : "Order created; awaiting verified online payment",
        },
      ],
      estimatedDeliveryDate: serviceability.estimatedDeliveryDate,
      idempotencyKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tx.set(db.doc(`orders/${orderId}`), orderDoc);

    // Create initial payment ledger record
    const payId = `pay-${Date.now()}`;
    tx.set(db.doc(`payments/${payId}`), {
      id: payId,
      paymentId: payId,
      orderId,
      orderNumber,
      customerId: uid,
      customerName: String(shippingAddress.fullName || "Customer"),
      customerPhone: String(shippingAddress.phone || ""),
      transactionId: `INIT-${orderId}`,
      paymentMethod,
      paymentGateway: orderDoc.paymentGateway,
      amount: total,
      amountPaid: 0,
      refundAmount: 0,
      currency: "INR",
      paymentStatus: "pending",
      paymentDate: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Save immutable GST Invoice record
    tx.set(db.doc(`invoices/${invoiceNumber}`), {
      invoiceNumber,
      orderId,
      orderNumber,
      customerId: uid,
      legalBusinessName: String(settings.legalBusinessName || "BV&J CO."),
      gstin: String(settings.gstin || "32ABHFB8691E1ZE"),
      businessAddress: String(
        settings.businessAddress ||
          "1st Floor, 17/373 A (New No.-20/586), Kolakkattil Building, Parambil Bazar, Poloor West, Kozhikode, Kerala 673012"
      ),
      hsnCode: String(settings.hsnCode || "6109"),
      shippingAddress: orderDoc.shippingAddress,
      items: verifiedItems,
      subtotal,
      discount,
      taxableValue,
      gstRate,
      cgst,
      sgst,
      igst,
      shippingCost,
      codCharge,
      total,
      paymentMethod,
      createdAt: nowIso,
    });

    return orderDoc;
  });

  // Payment Gateway Abstraction (Razorpay / Cashfree / PhonePe)
  let paymentOrder: Record<string, unknown> | null = null;
  if (paymentMethod === "online") {
    const rzpKeyId = process.env.RAZORPAY_KEY_ID;
    const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET;
    if (rzpKeyId && rzpKeySecret) {
      const auth = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(txResult.total * 100),
          currency: "INR",
          receipt: txResult.orderNumber,
          notes: { orderId: txResult.id },
        }),
      });
      if (rzpRes.ok) {
        const rzpData = (await rzpRes.json()) as Record<string, unknown>;
        paymentOrder = {
          provider: "razorpay",
          keyId: rzpKeyId,
          providerOrderId: rzpData.id,
          amount: rzpData.amount,
          currency: "INR",
        };
        await db.doc(`orders/${txResult.id}`).update({
          paymentProviderOrderId: rzpData.id,
        });
      }
    }
  }

  await emitBusinessEvent({
    eventType: "ORDER_CREATED",
    entityId: txResult.id,
    entityType: "order",
    idempotencyKey: `evt_order_created_${txResult.id}`,
    payload: { orderNumber: txResult.orderNumber, total: txResult.total, paymentMethod },
  });

  // Enqueue WhatsApp confirmation for confirmed COD orders
  if (paymentMethod === "cod" && txResult.shippingAddress?.phone) {
    const siteUrl = process.env.SITE_URL || "https://wildbeaver.in";
    await enqueueWhatsAppNotification({
      idempotencyKey: `wa_order_confirmed_${txResult.id}`,
      eventType: "ORDER_CONFIRMED",
      recipientPhone: String(txResult.shippingAddress.phone),
      templateName: process.env.WHATSAPP_ORDER_TEMPLATE_NAME || "wildbeaver_order_update",
      orderId: txResult.id,
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: txResult.orderNumber },
            { type: "text", text: "Confirmed (COD)" },
            {
              type: "text",
              text: `${siteUrl}/track-order?order=${encodeURIComponent(txResult.orderNumber)}`,
            },
          ],
        },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: `?order=${encodeURIComponent(txResult.orderNumber)}` }],
        },
      ],
    });
  }

  return { order: txResult, paymentOrder };
});

// ---------------------------------------------------------------------------
// 4. VERIFY ONLINE PAYMENT SIGNATURE & COMMIT RESERVED STOCK
// ---------------------------------------------------------------------------
export const verifyOnlinePayment = onCall(async (req) => {
  const orderId = String(req.data?.orderId || "").trim();
  const providerOrderId = String(req.data?.providerOrderId || "").trim();
  const providerPaymentId = String(req.data?.providerPaymentId || "").trim();
  const signature = String(req.data?.signature || "").trim();

  if (!orderId || !providerPaymentId) {
    throw new HttpsError("invalid-argument", "orderId and providerPaymentId required.");
  }

  // Verify HMAC signature when Razorpay secret is configured
  const rzpSecret = process.env.RAZORPAY_KEY_SECRET;
  if (rzpSecret) {
    const expected = crypto
      .createHmac("sha256", rzpSecret)
      .update(`${providerOrderId}|${providerPaymentId}`)
      .digest("hex");
    if (expected !== signature) {
      throw new HttpsError("permission-denied", "Invalid payment gateway signature.");
    }
  } else {
    throw new HttpsError(
      "failed-precondition",
      "Payment gateway server secret is not configured. Cannot verify payment."
    );
  }

  const nowIso = new Date().toISOString();
  await db.runTransaction(async (tx) => {
    const orderRef = db.doc(`orders/${orderId}`);
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) throw new HttpsError("not-found", "Order not found.");
    const order = orderSnap.data()!;
    if (order.paymentStatus === "paid") return; // Idempotent

    // Convert reserved stock -> committed stock
    const resRef = db.doc(`inventory_reservations/${orderId}`);
    const resSnap = await tx.get(resRef);
    if (resSnap.exists && resSnap.data()?.status === "active") {
      const items: Array<{ productId: string; variantId: string; quantity: number }> =
        resSnap.data()!.items || [];
      for (const item of items) {
        const pRef = db.doc(`products/${item.productId}`);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists) continue;
        const variants = (pSnap.data()!.variants || []).map(
          (v: Record<string, unknown>) => {
            if (v.id !== item.variantId) return v;
            return {
              ...v,
              reservedStock: Math.max(0, Number(v.reservedStock || 0) - item.quantity),
              committedStock: Number(v.committedStock || 0) + item.quantity,
            };
          }
        );
        tx.update(pRef, { variants, updatedAt: nowIso });
      }
      tx.update(resRef, { status: "committed", committedAt: nowIso });
    }

    tx.update(orderRef, {
      paymentStatus: "paid",
      amountPaid: order.total,
      amountPending: 0,
      paymentTransactionId: providerPaymentId,
      paymentDate: nowIso,
      status: "confirmed",
      statusHistory: FieldValue.arrayUnion({
        previousStatus: order.status || "pending",
        newStatus: "confirmed",
        changedBy: "payment_gateway",
        changedAt: nowIso,
        remarks: `Verified online payment (${providerPaymentId})`,
      }),
      updatedAt: nowIso,
    });
  });

  return { verified: true };
});

// ---------------------------------------------------------------------------
// 5. ADMIN ATOMIC INVENTORY ADJUSTMENT & SCHEDULED RESERVATION CLEANUP
// ---------------------------------------------------------------------------
export const adminAdjustInventory = onCall(async (req) => {
  const admin = await assertAdmin(req);
  const productId = String(req.data?.productId || "").trim();
  const variantId = String(req.data?.variantId || "").trim();
  const quantityDelta = Math.trunc(Number(req.data?.quantityDelta || 0));
  const movementType = String(req.data?.type || "manual_adjustment");
  const reason = String(req.data?.reason || "").trim();

  if (!productId || !variantId || quantityDelta === 0 || !reason) {
    throw new HttpsError(
      "invalid-argument",
      "productId, variantId, non-zero quantityDelta, and reason are required."
    );
  }

  const nowIso = new Date().toISOString();
  const result = await db.runTransaction(async (tx) => {
    const pRef = db.doc(`products/${productId}`);
    const pSnap = await tx.get(pRef);
    if (!pSnap.exists) throw new HttpsError("not-found", "Product not found.");
    const prod = pSnap.data()!;
    const variants: Array<Record<string, unknown>> = JSON.parse(
      JSON.stringify(prod.variants || [])
    );
    const idx = variants.findIndex((v) => v.id === variantId);
    if (idx < 0) throw new HttpsError("not-found", "Variant not found.");

    const prev = Number(variants[idx].inventory || 0);
    const next = Math.max(0, prev + quantityDelta);
    variants[idx].inventory = next;

    tx.update(pRef, { variants, updatedAt: nowIso });
    const mvRef = db.collection("inventory_movements").doc();
    tx.set(mvRef, {
      productId,
      productName: prod.name,
      variantId,
      sku: variants[idx].sku,
      size: variants[idx].size,
      type: movementType,
      quantityDelta,
      previousAvailable: prev,
      newAvailable: next,
      reason,
      actorUid: admin.email || admin.uid,
      createdAt: nowIso,
    });

    return { previousAvailable: prev, newAvailable: next };
  });

  return result;
});

export const cleanupExpiredReservations = onSchedule("every 10 minutes", async () => {
  const nowIso = new Date().toISOString();
  const expiredSnap = await db
    .collection("inventory_reservations")
    .where("status", "==", "active")
    .where("expiresAt", "<=", nowIso)
    .limit(50)
    .get();

  for (const resDoc of expiredSnap.docs) {
    const resData = resDoc.data();
    await db.runTransaction(async (tx) => {
      const fresh = await tx.get(resDoc.ref);
      if (!fresh.exists || fresh.data()?.status !== "active") return;

      for (const item of resData.items || []) {
        const pRef = db.doc(`products/${item.productId}`);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists) continue;
        const variants = (pSnap.data()!.variants || []).map(
          (v: Record<string, unknown>) => {
            if (v.id !== item.variantId) return v;
            return {
              ...v,
              inventory: Number(v.inventory || 0) + Number(item.quantity || 0),
              reservedStock: Math.max(
                0,
                Number(v.reservedStock || 0) - Number(item.quantity || 0)
              ),
            };
          }
        );
        tx.update(pRef, { variants, updatedAt: nowIso });
      }
      tx.update(resDoc.ref, { status: "expired", expiredAt: nowIso });
      tx.update(db.doc(`orders/${resData.orderId}`), {
        status: "payment_failed",
        paymentStatus: "cancelled",
        updatedAt: nowIso,
      });
    });
  }
});

// ---------------------------------------------------------------------------
// 6. CANCELLATION, RETURN & SIZE-EXCHANGE WORKFLOW
// ---------------------------------------------------------------------------
export const requestOrderCancellation = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Login required.");
  const orderId = String(req.data?.orderId || "").trim();
  const reason = String(req.data?.reason || "").trim();
  if (!orderId || !reason) {
    throw new HttpsError("invalid-argument", "orderId and cancellation reason are required.");
  }

  const nowIso = new Date().toISOString();
  const orderRef = db.doc(`orders/${orderId}`);
  const snap = await orderRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Order not found.");
  const order = snap.data()!;
  if (order.userId !== req.auth.uid) {
    throw new HttpsError("permission-denied", "You can only cancel your own orders.");
  }

  const cancellableStatuses = new Set(["pending", "confirmed", "processing", "packed"]);
  if (!cancellableStatuses.has(order.status)) {
    throw new HttpsError(
      "failed-precondition",
      "This order has already shipped and cannot be cancelled directly. Please request a return after delivery."
    );
  }

  // Release committed/reserved stock atomically
  await db.runTransaction(async (tx) => {
    for (const item of order.items || []) {
      const pRef = db.doc(`products/${item.productId}`);
      const pSnap = await tx.get(pRef);
      if (!pSnap.exists) continue;
      const variants = (pSnap.data()!.variants || []).map(
        (v: Record<string, unknown>) => {
          if (v.id !== item.variantId) return v;
          return {
            ...v,
            inventory: Number(v.inventory || 0) + Number(item.quantity || 0),
            committedStock: Math.max(0, Number(v.committedStock || 0) - Number(item.quantity || 0)),
          };
        }
      );
      tx.update(pRef, { variants, updatedAt: nowIso });
    }
    tx.update(orderRef, {
      status: "cancelled",
      cancellationReason: reason,
      statusHistory: FieldValue.arrayUnion({
        previousStatus: order.status,
        newStatus: "cancelled",
        changedBy: req.auth!.uid,
        changedAt: nowIso,
        remarks: `Customer cancelled: ${reason}`,
      }),
      updatedAt: nowIso,
    });
  });

  return { cancelled: true, refundRequired: order.paymentMethod === "online" && order.paymentStatus === "paid" };
});

export const requestReturnOrExchange = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Login required.");
  const orderId = String(req.data?.orderId || "").trim();
  const type = req.data?.type === "exchange" ? "exchange" : "return";
  const reason = String(req.data?.reason || "").trim();
  const comments = String(req.data?.comments || "").trim();
  const items: Array<{
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    size: string;
    quantity: number;
    unitPrice: number;
    exchangeSize?: string;
  }> = Array.isArray(req.data?.items) ? req.data.items : [];

  if (!orderId || !reason || items.length === 0) {
    throw new HttpsError("invalid-argument", "orderId, reason, and items are required.");
  }

  const orderSnap = await db.doc(`orders/${orderId}`).get();
  if (!orderSnap.exists) throw new HttpsError("not-found", "Order not found.");
  const order = orderSnap.data()!;
  if (order.userId !== req.auth.uid) {
    throw new HttpsError("permission-denied", "Access denied.");
  }
  if (order.status !== "delivered") {
    throw new HttpsError(
      "failed-precondition",
      "Returns or size exchanges can only be requested for delivered orders."
    );
  }

  const nowIso = new Date().toISOString();
  const retRef = db.collection("returns").doc();
  const returnDoc = {
    id: retRef.id,
    orderId,
    orderNumber: order.orderNumber,
    customerId: req.auth.uid,
    customerName: order.shippingAddress?.fullName || "Customer",
    customerPhone: order.shippingAddress?.phone || "",
    type,
    items,
    reason,
    comments,
    status: "requested",
    restocked: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await retRef.set(returnDoc);
  await db.doc(`orders/${orderId}`).update({
    status: "return_requested",
    statusHistory: FieldValue.arrayUnion({
      previousStatus: order.status,
      newStatus: "return_requested",
      changedBy: req.auth.uid,
      changedAt: nowIso,
      remarks: `Customer requested ${type}: ${reason}`,
    }),
    updatedAt: nowIso,
  });

  return { request: returnDoc };
});

export const adminProcessReturnExchange = onCall(async (req) => {
  const admin = await assertAdmin(req);
  const returnId = String(req.data?.returnId || "").trim();
  const status = String(req.data?.status || "").trim();
  const inspectionCondition = req.data?.inspectionCondition as "resellable" | "damaged" | undefined;
  const adminNotes = String(req.data?.adminNotes || "").trim();
  const pickupAwb = String(req.data?.pickupAwb || "").trim();
  const refundAmount = req.data?.refundAmount !== undefined ? Number(req.data.refundAmount) : undefined;

  if (!returnId || !status) {
    throw new HttpsError("invalid-argument", "returnId and status are required.");
  }

  const nowIso = new Date().toISOString();
  const retRef = db.doc(`returns/${returnId}`);
  const snap = await retRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Return request not found.");
  const ret = snap.data()!;

  // Restock ONLY after physical inspection confirms item is resellable (and never twice!)
  let didRestock = Boolean(ret.restocked);
  if (inspectionCondition === "resellable" && !ret.restocked) {
    await db.runTransaction(async (tx) => {
      for (const item of ret.items || []) {
        const pRef = db.doc(`products/${item.productId}`);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists) continue;
        const variants = (pSnap.data()!.variants || []).map(
          (v: Record<string, unknown>) => {
            if (v.id !== item.variantId) return v;
            return {
              ...v,
              inventory: Number(v.inventory || 0) + Number(item.quantity || 1),
            };
          }
        );
        tx.update(pRef, { variants, updatedAt: nowIso });
        tx.set(db.collection("inventory_movements").doc(), {
          productId: item.productId,
          productName: item.name,
          variantId: item.variantId,
          sku: item.sku,
          size: item.size,
          type: "return_restocked",
          quantityDelta: Number(item.quantity || 1),
          orderId: ret.orderId,
          reason: `Return ${returnId} inspected resellable`,
          actorUid: admin.email || admin.uid,
          createdAt: nowIso,
        });
      }
    });
    didRestock = true;
  }

  await retRef.update({
    status,
    ...(inspectionCondition ? { inspectionCondition } : {}),
    restocked: didRestock,
    ...(adminNotes ? { adminNotes } : {}),
    ...(pickupAwb ? { pickupAwb } : {}),
    ...(refundAmount !== undefined ? { refundAmount } : {}),
    updatedAt: nowIso,
  });

  return { updated: true, status, restocked: didRestock };
});

// ---------------------------------------------------------------------------
// 7. EVENT-DRIVEN WHATSAPP NOTIFICATION WORKER & WEBHOOK
// ---------------------------------------------------------------------------
export const processNotificationQueue = onSchedule("every 1 minutes", async () => {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";
  if (!accessToken || !phoneNumberId) return;

  const nowIso = new Date().toISOString();
  const snap = await db
    .collection("notification_queue")
    .where("status", "==", "queued")
    .where("nextAttemptAt", "<=", nowIso)
    .limit(25)
    .get();

  for (const docSnap of snap.docs) {
    const job = docSnap.data();
    const attempts = Number(job.attempts || 0) + 1;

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
            to: String(job.recipientPhone).replace(/\D/g, ""),
            type: "template",
            template: {
              name: job.templateName,
              language: { code: job.templateLang || "en_US" },
              components: job.components || [],
            },
          }),
        }
      );

      if (res.ok) {
        const respJson = (await res.json()) as { messages?: Array<{ id?: string }> };
        const wamid = respJson.messages?.[0]?.id || "";
        await docSnap.ref.update({
          status: "sent",
          attempts,
          wamid,
          updatedAt: new Date().toISOString(),
        });
        await db.collection("notification_logs").add({
          eventType: job.eventType,
          channel: "whatsapp",
          templateName: job.templateName,
          recipientPhone: job.recipientPhone,
          orderId: job.orderId || null,
          wamid,
          status: "sent",
          attempts,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        const errText = await res.text();
        const backoffMs = Math.min(60, Math.pow(2, attempts)) * 60 * 1000;
        await docSnap.ref.update({
          status: attempts >= 4 ? "failed" : "queued",
          attempts,
          errorMessage: errText.slice(0, 200),
          nextAttemptAt: new Date(Date.now() + backoffMs).toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      await docSnap.ref.update({
        status: attempts >= 4 ? "failed" : "queued",
        attempts,
        errorMessage: (err as Error).message,
        updatedAt: new Date().toISOString(),
      });
    }
  }
});

export const whatsappWebhook = onRequest(async (req, res) => {
  // Meta webhook verification challenge
  if (req.method === "GET") {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    if (
      mode === "subscribe" &&
      token === (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "wildbeaver_wa_verify")
    ) {
      res.status(200).send(challenge);
      return;
    }
    res.sendStatus(403);
    return;
  }

  // Delivery / Read / Failed status updates
  const statuses =
    req.body?.entry?.[0]?.changes?.[0]?.value?.statuses || [];
  for (const st of statuses) {
    if (!st.id || !st.status) continue;
    const logs = await db
      .collection("notification_logs")
      .where("wamid", "==", st.id)
      .limit(1)
      .get();
    if (!logs.empty) {
      await logs.docs[0].ref.update({
        status: st.status,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  res.status(200).json({ received: true });
});
