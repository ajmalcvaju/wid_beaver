import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import {
  getAdminDb,
  normalizePhoneE164,
  verifyBearerToken,
} from "@/lib/server/firebaseAdmin";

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
    const templateName = process.env.WHATSAPP_PROMO_TEMPLATE_NAME || "wildbeaver_promo_offer";
    const templateLang = process.env.WHATSAPP_PROMO_TEMPLATE_LANG || "en_US";

    if (!accessToken || !phoneNumberId) {
      return NextResponse.json(
        { error: "WhatsApp Business API credentials are not configured." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const imageUrl = String(body.imageUrl || "").trim();
    const message = String(body.message || "").trim();
    const offerDetails = String(body.offerDetails || "").trim();
    const couponCode = String(body.couponCode || "").trim();
    const audience = String(body.audience || "all");
    const customerIds: string[] = Array.isArray(body.customerIds)
      ? body.customerIds.map(String)
      : [];
    const customRecipients = Array.isArray(body.customRecipients)
      ? (body.customRecipients as Array<{ name?: string; phone?: string }>)
      : [];
    const importedListName = String(body.importedListName || "").trim();
    const testPhone = String(body.testPhone || "").trim();

    if (!message || !offerDetails || !couponCode) {
      return NextResponse.json(
        { error: "Promo message, offer details, and coupon code are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const recipients: Array<{ name: string; phone: string }> = [];

    if (testPhone) {
      const normalized = normalizePhoneE164("+91", testPhone);
      if (!normalized) {
        return NextResponse.json({ error: "Invalid test phone number." }, { status: 400 });
      }
      recipients.push({ name: "Friend", phone: normalized });
    } else if (audience === "imported") {
      const seen = new Set<string>();
      for (const item of customRecipients) {
        const rawPhone = String(item?.phone || "").trim();
        if (!rawPhone) continue;
        const normalized = normalizePhoneE164("+91", rawPhone);
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);
        const firstName =
          String(item?.name || "Friend")
            .trim()
            .split(/\s+/)[0] || "Friend";
        recipients.push({ name: firstName, phone: normalized });
      }
    } else {
      const usersSnap = await db.collection("users").get();
      const orderCounts = new Map<string, number>();
      if (audience === "repeat" || audience === "with_orders") {
        const ordersSnap = await db.collection("orders").get();
        ordersSnap.forEach((d) => {
          const uid = String(d.data()?.userId || "");
          if (uid) orderCounts.set(uid, (orderCounts.get(uid) || 0) + 1);
        });
      }
      usersSnap.forEach((docSnap) => {
        const u = docSnap.data();
        if (u.role === "admin" || u.accountStatus === "blocked" || u.accountStatus === "deleted") {
          return;
        }
        const phone = String(u.phone || "").trim();
        if (!phone) return;
        if (audience === "selected" && !customerIds.includes(docSnap.id)) return;
        if (audience === "with_orders" && (orderCounts.get(docSnap.id) || 0) < 1) return;
        if (audience === "repeat" && (orderCounts.get(docSnap.id) || 0) < 2) return;
        recipients.push({
          name: String(u.displayName || u.name || "Friend").split(" ")[0] || "Friend",
          phone,
        });
      });
    }

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: "No eligible customers with WhatsApp phone numbers matched." },
        { status: 400 }
      );
    }

    const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const r of recipients) {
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
          { type: "text", text: r.name },
          { type: "text", text: message },
          { type: "text", text: offerDetails },
          { type: "text", text: couponCode },
        ],
      });

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: r.phone.replace(/\D/g, ""),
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
        if (errors.length < 5) errors.push(`${r.phone}: ${txt.slice(0, 140)}`);
      }
    }

    const nowIso = new Date().toISOString();
    const campaignRef = await db.collection("whatsapp_campaigns").add({
      imageUrl: imageUrl || null,
      message,
      offerDetails,
      couponCode,
      audience: testPhone ? "test" : audience,
      importedListName: importedListName || null,
      testPhone: testPhone || null,
      totalTargeted: recipients.length,
      sentCount,
      failedCount,
      createdBy: caller.email || caller.uid,
      createdAt: nowIso,
      serverTimestamp: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      campaignId: campaignRef.id,
      totalTargeted: recipients.length,
      sentCount,
      failedCount,
      errors,
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to send WhatsApp promo." },
      { status: 500 }
    );
  }
}
