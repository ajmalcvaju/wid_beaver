import { NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const apiVersion = process.env.WHATSAPP_API_VERSION || "v25.0";
    const templateName = process.env.WHATSAPP_ORDER_TEMPLATE_NAME || "wildbeaver_order_update";
    const templateLang = process.env.WHATSAPP_ORDER_TEMPLATE_LANG || "en_US";

    if (!accessToken || !phoneNumberId) {
      return NextResponse.json(
        { whatsappSent: false, whatsappError: "WhatsApp API credentials not configured." },
        { status: 200 }
      );
    }

    const body = (await req.json()) as {
      phone?: string;
      orderNumber?: string;
      status?: string;
      trackingUrl?: string;
    };

    const phone = String(body.phone || "").replace(/\D/g, "");
    const orderNumber = String(body.orderNumber || "").trim();
    const statusLabel = String(body.status || "updated")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const trackingUrl =
      String(body.trackingUrl || "").trim() ||
      `https://wildbeaver.in/track-order?order=${encodeURIComponent(orderNumber)}`;

    if (!phone || !orderNumber) {
      return NextResponse.json(
        { whatsappSent: false, whatsappError: "Customer phone or order number missing." },
        { status: 200 }
      );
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
          to: phone,
          type: "template",
          template: {
            name: templateName,
            language: { code: templateLang },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: orderNumber },
                  { type: "text", text: statusLabel },
                  { type: "text", text: trackingUrl },
                ],
              },
              {
                type: "button",
                sub_type: "url",
                index: "0",
                parameters: [{ type: "text", text: `?order=${encodeURIComponent(orderNumber)}` }],
              },
            ],
          },
        }),
      }
    );

    if (!res.ok) {
      const txt = await res.text();
      return NextResponse.json(
        { whatsappSent: false, whatsappError: txt.slice(0, 180) },
        { status: 200 }
      );
    }

    return NextResponse.json({ whatsappSent: true });
  } catch (err) {
    return NextResponse.json(
      { whatsappSent: false, whatsappError: (err as Error).message },
      { status: 200 }
    );
  }
}
