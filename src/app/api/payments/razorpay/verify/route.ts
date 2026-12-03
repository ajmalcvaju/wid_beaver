import * as crypto from "crypto";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      return NextResponse.json(
        { error: "Razorpay secret is not configured on the server." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as {
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
      orderId?: string;
    };

    const razorpayOrderId = String(body.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
    const razorpaySignature = String(body.razorpay_signature || "").trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { error: "Missing Razorpay payment verification parameters." },
        { status: 400 }
      );
    }

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    const isValid =
      expectedSignature.length === razorpaySignature.length &&
      crypto.timingSafeEqual(
        Buffer.from(expectedSignature, "utf8"),
        Buffer.from(razorpaySignature, "utf8")
      );

    if (!isValid) {
      return NextResponse.json(
        { error: "Razorpay payment signature verification failed." },
        { status: 400 }
      );
    }

    // Best-effort sync to Firestore order & payment records if orderId is passed
    if (body.orderId) {
      try {
        const db = getAdminDb();
        const nowIso = new Date().toISOString();
        await db.doc(`orders/${body.orderId}`).set(
          {
            paymentStatus: "paid",
            status: "confirmed",
            paymentGateway: "razorpay",
            paymentGatewayOrderId: razorpayOrderId,
            paymentTransactionId: razorpayPaymentId,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      } catch (syncErr) {
        console.warn("[razorpay/verify] Firestore sync skipped:", syncErr);
      }
    }

    return NextResponse.json({
      verified: true,
      razorpayOrderId,
      razorpayPaymentId,
    });
  } catch (err) {
    console.error("[razorpay/verify] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Unable to verify Razorpay payment." },
      { status: 500 }
    );
  }
}
