import { NextResponse } from "next/server";
import { getAdminDb, verifyBearerToken } from "@/lib/server/firebaseAdmin";
import {
  createAndDispatchShiprocketOrder,
  generateShiprocketLabelUrl,
} from "@/lib/server/shiprocket";
import type { Order } from "@/types/ecommerce";

export const runtime = "nodejs";

/**
 * POST /api/shipping/shiprocket/ship/
 * Admin-only: Creates order in Shiprocket, assigns AWB, schedules pickup,
 * generates printable PDF label, updates Firestore order, and optionally sends WhatsApp tracking.
 */
export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json(
        { error: "Admin privileges required." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      orderId?: string;
      action?: "ship" | "label";
      sendWhatsApp?: boolean;
    };

    const orderId = String(body.orderId || "").trim();
    if (!orderId) {
      return NextResponse.json({ error: "orderId is required." }, { status: 400 });
    }

    const db = getAdminDb();
    const orderRef = db.doc(`orders/${orderId}`);
    const snap = await orderRef.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const order = { id: snap.id, ...(snap.data() as Omit<Order, "id">) };

    // Just fetch / regenerate PDF label for an existing Shiprocket shipment
    if (body.action === "label") {
      const shipmentId = Number(order.shiprocketShipmentId || 0);
      if (!shipmentId) {
        return NextResponse.json(
          { error: "No Shiprocket shipment linked to this order yet." },
          { status: 400 }
        );
      }
      const labelUrl = await generateShiprocketLabelUrl(shipmentId);
      await orderRef.set(
        { shippingLabelUrl: labelUrl, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      return NextResponse.json({ labelUrl });
    }

    // Create + dispatch order in Shiprocket
    const isCod =
      order.paymentMethod === "cod" || order.paymentStatus === "pending";

    const result = await createAndDispatchShiprocketOrder({
      orderNumber: order.orderNumber,
      orderDateIso: order.createdAt || new Date().toISOString(),
      customerName: order.shippingAddress.fullName || "WildBeaver Customer",
      customerEmail: order.shippingAddress.email || "support@wildbeaver.in",
      customerPhone: order.shippingAddress.phone || "",
      addressLine1: order.shippingAddress.line1 || "",
      addressLine2: order.shippingAddress.line2 || "",
      city: order.shippingAddress.city || "",
      state: order.shippingAddress.state || "",
      postalCode: order.shippingAddress.postalCode || "",
      country: order.shippingAddress.country || "India",
      paymentMethod: isCod ? "COD" : "Prepaid",
      subtotal: Math.max(1, Number(order.total || order.subtotal || 0)),
      items: (order.items || []).map((i) => ({
        name: `${i.name} (${i.size})`,
        sku: i.sku || i.variantId || "WB-TEE",
        units: Math.max(1, Number(i.quantity || 1)),
        selling_price: Math.max(1, Number(i.price || 0)),
      })),
    });

    const nowIso = new Date().toISOString();
    const nextStatus = result.awbCode ? "shipped" : order.status;
    const historyEntry = {
      previousStatus: order.status,
      newStatus: nextStatus,
      changedBy: caller.uid,
      changedAt: nowIso,
      remarks: result.awbCode
        ? `Dispatched via Shiprocket (${result.courierName || "Courier"} · AWB: ${result.awbCode})`
        : `Created in Shiprocket (Order #${result.shiprocketOrderId})`,
    };

    await orderRef.set(
      {
        status: nextStatus,
        statusHistory: [...(order.statusHistory || []), historyEntry],
        shiprocketOrderId: result.shiprocketOrderId,
        shiprocketShipmentId: result.shiprocketShipmentId,
        ...(result.awbCode ? { trackingNumber: result.awbCode } : {}),
        ...(result.courierName ? { shippingCarrier: result.courierName } : {}),
        ...(result.labelUrl ? { shippingLabelUrl: result.labelUrl } : {}),
        updatedAt: nowIso,
      },
      { merge: true }
    );

    // Optional WhatsApp tracking update
    let whatsappSent = false;
    let whatsappError = "";
    if (
      body.sendWhatsApp !== false &&
      result.awbCode &&
      order.shippingAddress?.phone &&
      process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID
    ) {
      try {
        const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";
        const templateName =
          process.env.WHATSAPP_ORDER_TEMPLATE_NAME || "wildbeaver_order_update";
        const templateLang =
          process.env.WHATSAPP_ORDER_TEMPLATE_LANG || "en_US";
        const trackingUrl = `https://wildbeaver.in/track-order?order=${encodeURIComponent(
          order.orderNumber
        )}`;
        const waRes = await fetch(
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
              to: order.shippingAddress.phone.replace(/\D/g, ""),
              type: "template",
              template: {
                name: templateName,
                language: { code: templateLang },
                components: [
                  {
                    type: "body",
                    parameters: [
                      { type: "text", text: order.orderNumber },
                      { type: "text", text: "Shipped" },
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
        );
        if (waRes.ok) {
          whatsappSent = true;
        } else {
          whatsappError = (await waRes.text()).slice(0, 160);
        }
      } catch (err) {
        whatsappError = (err as Error).message;
      }
    }

    return NextResponse.json({
      ...result,
      status: nextStatus,
      whatsappSent,
      whatsappError,
    });
  } catch (err) {
    console.error("[shiprocket/ship] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Shiprocket dispatch failed." },
      { status: 500 }
    );
  }
}
