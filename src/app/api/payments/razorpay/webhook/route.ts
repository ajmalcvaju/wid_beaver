import * as crypto from "crypto";
import { NextResponse } from "next/server";
import { confirmPaidRazorpayOrder } from "@/lib/server/confirmPaidOrder";

export const runtime = "nodejs";

/**
 * POST /api/payments/razorpay/webhook/
 * Server-to-server Razorpay webhook so orders are automatically confirmed in Firestore
 * even if the customer closes their browser / UPI app before returning to wildbeaver.in.
 */
export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature")?.trim() || "";
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();

    if (webhookSecret) {
      if (!signature) {
        return NextResponse.json(
          { error: "Missing x-razorpay-signature header." },
          { status: 401 }
        );
      }
      const expected = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");
      const valid =
        expected.length === signature.length &&
        crypto.timingSafeEqual(
          Buffer.from(expected, "utf8"),
          Buffer.from(signature, "utf8")
        );
      if (!valid) {
        return NextResponse.json(
          { error: "Invalid webhook signature." },
          { status: 401 }
        );
      }
    }

    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
            notes?: Record<string, string>;
          };
        };
        order?: {
          entity?: {
            id?: string;
            notes?: Record<string, string>;
          };
        };
      };
    };

    if (event.event === "payment.captured" || event.event === "order.paid") {
      const paymentEntity = event.payload?.payment?.entity;
      const orderEntity = event.payload?.order?.entity;
      const razorpayOrderId =
        paymentEntity?.order_id || orderEntity?.id || "";
      const razorpayPaymentId = paymentEntity?.id || "";
      const orderId =
        paymentEntity?.notes?.orderId || orderEntity?.notes?.orderId || undefined;

      if (razorpayOrderId && razorpayPaymentId) {
        await confirmPaidRazorpayOrder({
          orderId,
          razorpayOrderId,
          razorpayPaymentId,
          actor: "razorpay_webhook",
        });
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[razorpay/webhook] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Webhook processing error." },
      { status: 500 }
    );
  }
}
