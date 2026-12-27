import * as crypto from "crypto";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminAuth,
  getAdminDb,
  normalizePhoneE164,
  verifyBearerToken,
} from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 15 * 60 * 1000;

function hashOtp(otp: string, salt: string): string {
  const secret =
    process.env.OTP_HASH_SECRET || process.env.WHATSAPP_ACCESS_TOKEN || "wb-otp-salt";
  return crypto.createHmac("sha256", secret).update(`${salt}:${otp}`).digest("hex");
}

async function sendWhatsAppOtpTemplate(toE164: string, otpCode: string) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const templateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME || "wildbeaver_otp_auth";
  const templateLang = process.env.WHATSAPP_OTP_TEMPLATE_LANG || "en_US";
  const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";

  if (!accessToken || !phoneNumberId) {
    throw new Error("WhatsApp Business API credentials are not configured on the server.");
  }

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
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    console.error("[whatsapp-otp] Meta Graph API delivery failed:", res.status, errText);
    throw new Error(
      "We're unable to send a WhatsApp verification code right now. Please try again in a few minutes or contact support@wildbeaver.in."
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const db = getAdminDb();
    const auth = getAdminAuth();

    if (action === "request") {
      const mode = String(body.mode || "login");
      const normalizedPhone = normalizePhoneE164(
        String(body.countryCode || "+91"),
        String(body.phoneNumber || "")
      );
      if (normalizedPhone.length < 10) {
        return NextResponse.json(
          { error: "Please enter a valid mobile number with country code." },
          { status: 400 }
        );
      }

      const existingSnap = await db
        .collection("users")
        .where("normalizedPhone", "==", normalizedPhone)
        .limit(1)
        .get();
      const existingUser = existingSnap.empty ? null : existingSnap.docs[0].data();

      if (mode === "signup" && existingUser && existingUser.accountStatus !== "deleted") {
        return NextResponse.json(
          { error: "This mobile number is already registered. Please log in instead." },
          { status: 409 }
        );
      }
      if (mode === "login") {
        if (!existingUser || existingUser.accountStatus === "deleted") {
          return NextResponse.json(
            { error: "No account found with this mobile number. Please sign up first." },
            { status: 404 }
          );
        }
        if (existingUser.accountStatus === "blocked") {
          return NextResponse.json(
            { error: "Your account has been suspended. Please contact support@wildbeaver.in." },
            { status: 403 }
          );
        }
      }
      if (mode === "change_phone") {
        const caller = await verifyBearerToken(req);
        if (!caller) {
          return NextResponse.json({ error: "Authentication required." }, { status: 401 });
        }
        if (existingUser && existingSnap.docs[0].id !== caller.uid) {
          return NextResponse.json(
            { error: "This mobile number is already linked to another account." },
            { status: 409 }
          );
        }
      }

      const sessionRef = db.doc(`otp_sessions/${normalizedPhone}`);
      const sessionSnap = await sessionRef.get();
      const now = Date.now();

      if (sessionSnap.exists) {
        const s = sessionSnap.data()!;
        if (s.lockedUntil && Number(s.lockedUntil) > now) {
          const waitMin = Math.ceil((Number(s.lockedUntil) - now) / 60000);
          return NextResponse.json(
            { error: `Too many failed attempts. Please try again in ${waitMin} minute(s).` },
            { status: 429 }
          );
        }
        if (s.lastSentAt && now - Number(s.lastSentAt) < OTP_RESEND_COOLDOWN_MS) {
          const waitSec = Math.ceil(
            (OTP_RESEND_COOLDOWN_MS - (now - Number(s.lastSentAt))) / 1000
          );
          return NextResponse.json(
            { error: `Please wait ${waitSec}s before requesting another OTP.` },
            { status: 429 }
          );
        }
      }

      const otpCode = String(crypto.randomInt(100000, 999999));
      const salt = crypto.randomBytes(16).toString("hex");
      const otpHash = hashOtp(otpCode, salt);

      await sendWhatsAppOtpTemplate(normalizedPhone, otpCode);

      await sessionRef.set({
        normalizedPhone,
        mode,
        otpHash,
        salt,
        attempts: 0,
        used: false,
        lastSentAt: now,
        expiresAt: now + OTP_TTL_MS,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({
        sent: true,
        normalizedPhone,
        expiresInSec: OTP_TTL_MS / 1000,
        resendCooldownSec: OTP_RESEND_COOLDOWN_MS / 1000,
      });
    }

    if (action === "verify") {
      const normalizedPhone = normalizePhoneE164(
        String(body.countryCode || "+91"),
        String(body.phoneNumber || "")
      );
      const otp = String(body.otp || "").replace(/\D/g, "");
      const mode = String(body.mode || "login");

      if (otp.length !== 6) {
        return NextResponse.json({ error: "Enter a valid 6-digit OTP." }, { status: 400 });
      }

      const sessionRef = db.doc(`otp_sessions/${normalizedPhone}`);
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists) {
        return NextResponse.json(
          { error: "No active OTP session found. Please request a new code." },
          { status: 404 }
        );
      }

      const s = sessionSnap.data()!;
      const now = Date.now();
      if (s.used) {
        return NextResponse.json(
          { error: "This OTP has already been used. Please request a new code." },
          { status: 400 }
        );
      }
      if (Number(s.expiresAt) < now) {
        return NextResponse.json(
          { error: "OTP has expired. Please request a new code." },
          { status: 400 }
        );
      }

      const candidateHash = hashOtp(otp, String(s.salt));
      if (candidateHash !== s.otpHash) {
        const nextAttempts = Number(s.attempts || 0) + 1;
        await sessionRef.update({
          attempts: nextAttempts,
          ...(nextAttempts >= OTP_MAX_ATTEMPTS
            ? { lockedUntil: now + OTP_LOCKOUT_MS }
            : {}),
        });
        return NextResponse.json(
          {
            error:
              nextAttempts >= OTP_MAX_ATTEMPTS
                ? "Maximum attempts reached. Temporarily locked for 15 minutes."
                : `Invalid OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
          },
          { status: 400 }
        );
      }

      await sessionRef.update({ used: true, verifiedAt: now });
      const nowIso = new Date().toISOString();

      if (mode === "change_phone") {
        const caller = await verifyBearerToken(req);
        if (!caller) {
          return NextResponse.json({ error: "Authentication required." }, { status: 401 });
        }
        await auth.updateUser(caller.uid, { phoneNumber: normalizedPhone }).catch(() => {});
        await db.doc(`users/${caller.uid}`).update({
          phone: normalizedPhone,
          normalizedPhone,
          phoneVerified: true,
          updatedAt: nowIso,
        });
        return NextResponse.json({ verified: true, normalizedPhone });
      }

      const existingSnap = await db
        .collection("users")
        .where("normalizedPhone", "==", normalizedPhone)
        .limit(1)
        .get();

      let uid: string;
      let profile: Record<string, unknown>;

      if (existingSnap.empty) {
        let fbUser;
        try {
          fbUser = await auth.getUserByPhoneNumber(normalizedPhone);
        } catch {
          fbUser = await auth.createUser({
            phoneNumber: normalizedPhone,
            displayName: String(body.fullName || "WildBeaver Customer").trim(),
            ...(body.email ? { email: String(body.email).trim() } : {}),
          });
        }
        uid = fbUser.uid;
        profile = {
          uid,
          displayName: String(body.fullName || fbUser.displayName || "WildBeaver Customer").trim(),
          email: String(body.email || fbUser.email || "").trim(),
          phone: normalizedPhone,
          normalizedPhone,
          phoneVerified: true,
          role: "customer",
          accountStatus: "active",
          addresses: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          lastLoginAt: nowIso,
        };
        await db.doc(`users/${uid}`).set(profile, { merge: true });
      } else {
        uid = existingSnap.docs[0].id;
        const existingData = existingSnap.docs[0].data();
        if (existingData.accountStatus === "blocked") {
          return NextResponse.json(
            { error: "Your account has been suspended. Please contact support@wildbeaver.in." },
            { status: 403 }
          );
        }
        profile = { ...existingData, uid, lastLoginAt: nowIso, updatedAt: nowIso };
        await db.doc(`users/${uid}`).update({ lastLoginAt: nowIso, updatedAt: nowIso });
      }

      const customToken = await auth.createCustomToken(uid, {
        phone: normalizedPhone,
        role: profile.role || "customer",
      });

      return NextResponse.json({
        verified: true,
        customToken,
        profile,
      });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    console.error("[whatsapp-otp] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "WhatsApp OTP error." },
      { status: 500 }
    );
  }
}
