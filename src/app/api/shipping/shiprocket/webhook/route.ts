import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebaseAdmin";
import type { Order, OrderStatus } from "@/types/ecommerce";

export const runtime = "nodejs";

function mapShiprocketStatus(rawStatus: string): OrderStatus | null {
  const s = rawStatus.trim().toUpperCase();
  if (s.includes("DELIVERED") && !s.includes("RTO") && !s.includes("UNDELIVERED")) {
    return "delivered";
  }
  if (s.includes("OUT FOR DELIVERY")) return "out_for_delivery";
  if (
    s.includes("IN TRANSIT") ||
    s.includes("SHIPPED") ||
    s.includes("PICKED UP") ||
    s.includes("DISPATCHED")
  ) {
    return "shipped";
  }
  if (s.includes("RTO DELIVERED")) return "rto_delivered";
  if (s.includes("RTO")) return "rto_initiated";
  if (s.includes("UNDELIVERED") || s.includes("FAILED")) return "delivery_failed";
  if (s.includes("CANCEL")) return "cancelled";
  return null;
}

/**
 * POST /api/shipping/shiprocket/webhook/
 * Receives live Shiprocket tracking scans, updates Firestore order status,
 * and triggers the wildbeaver_order_update WhatsApp message automatically.
 */
export async function POST(req: Request) {
  try {
    const expectedToken = process.env.SHIPROCKET_WEBHOOK_TOKEN?.trim();
    if (expectedToken) {
      const provided = req.headers.get("x-api-key") || "";
      if (provided !== expectedToken) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const body = (await req.json()) as {
      awb?: string;
      order_id?: string;
      sr_order_id?: number;
      current_status?: string;
      courier_name?: string;
      etd?: string;
    };

    const orderNumber = String(body.order_id || "").trim();
    const awb = String(body.awb || "").trim();
    const rawStatus = String(body.current_status || "").trim();
    const mappedStatus = mapShiprocketStatus(rawStatus);

    if ((!orderNumber && !awb) || !mappedStatus) {
      return NextResponse.json({ received: true, ignored: true });
    }

    const db = getAdminDb();
    let snap = orderNumber
      ? await db
          .collection("orders")
          .where("orderNumber", "==", orderNumber)
          .limit(1)
          .get()
      : null;

    if ((!snap || snap.empty) && awb) {
      snap = await db
        .collection("orders")
        .where("trackingNumber", "==", awb)
        .limit(1)
        .get();
    }

    if (!snap || snap.empty) {
      return NextResponse.json({ received: true, matched: false });
    }

    const docRef = snap.docs[0].ref;
    const order = snap.docs[0].data() as Order;
    if (order.status === mappedStatus) {
      return NextResponse.json({ received: true, unchanged: true });
    }

    const nowIso = new Date().toISOString();
    await docRef.set(
      {
        status: mappedStatus,
        ...(awb ? { trackingNumber: awb } : {}),
        ...(body.courier_name ? { shippingCarrier: body.courier_name } : {}),
        ...(body.etd ? { estimatedDeliveryDate: body.etd } : {}),
        statusHistory: [
          ...(order.statusHistory || []),
          {
            previousStatus: order.status,
            newStatus: mappedStatus,
            changedBy: "shiprocket_webhook",
            changedAt: nowIso,
            remarks: `Shiprocket scan: ${rawStatus}`,
          },
        ],
        updatedAt: nowIso,
      },
      { merge: true }
    );

    // Send automatic WhatsApp tracking update
    const phone = order.shippingAddress?.phone?.replace(/\D/g, "") || "";
    if (
      phone &&
      process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID
    ) {
      const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";
      const templateName =
        process.env.WHATSAPP_ORDER_TEMPLATE_NAME || "wildbeaver_order_update";
      const templateLang =
        process.env.WHATSAPP_ORDER_TEMPLATE_LANG || "en_US";
      const statusLabel = mappedStatus
        .replace(/_/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const trackingUrl = `https://wildbeaver.in/track-order?order=${encodeURIComponent(
        order.orderNumber
      )}`;

      await fetch(
        `https://graph.facebook.com/${apiVersion}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: phone,
            type: "template",
            template: {
              name: templateName,
              language: { code: templateLang },
              components: [
                {
                  type: "body",
                  parameters: [
                    { type: "text", text: order.orderNumber },
                    { type: "text", text: statusLabel },
                    { type: "text", text: trackingUrl },
                  ],
                },
                {
                  type: "button",
                  sub_type: "url",
                  index: "0",
                  parameters: [
                    {
                      type: "text",
                      text: `?order=${encodeURIComponent(order.orderNumber)}`,
                    },
                  ],
                },
              ],
            },
          }),
        }
      ).catch(() => {});
    }

    return NextResponse.json({
      received: true,
      orderNumber: order.orderNumber,
      status: mappedStatus,
    });
  } catch (err) {
    console.error("[shiprocket/webhook] Error:", err);
    return NextResponse.json({ received: true }, { status: 200 });
  }
}
