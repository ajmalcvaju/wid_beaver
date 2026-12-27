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
    const promoTemplateName = process.env.WHATSAPP_PROMO_TEMPLATE_NAME || "wildbeaver_promo_offer";
    const simpleTemplateName =
      process.env.WHATSAPP_SIMPLE_PROMO_TEMPLATE_NAME || "wildbeaver_announcement";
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
    const includeOfferSection = body.includeOfferSection !== false;
    const templateName = includeOfferSection ? promoTemplateName : simpleTemplateName;
    const audience = String(body.audience || "all");
    const customerIds: string[] = Array.isArray(body.customerIds)
      ? body.customerIds.map(String)
      : [];
    const customRecipients = Array.isArray(body.customRecipients)
      ? (body.customRecipients as Array<{ name?: string; phone?: string }>)
      : [];
    const importedListName = String(body.importedListName || "").trim();
    const testPhone = String(body.testPhone || "").trim();

    if (includeOfferSection && !message && !offerDetails && !couponCode) {
      return NextResponse.json(
        { error: "Please enter at least a promo message or offer details." },
        { status: 400 }
      );
    }
    if (!includeOfferSection && !message) {
      return NextResponse.json(
        { error: "Please enter a promo message." },
        { status: 400 }
      );
    }

    const sanitizeParam = (val: string) =>
      val.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();

    // Meta's approved template expects non-empty values for {{2}}, {{3}}, {{4}}
    const resolvedMessage =
      sanitizeParam(message) || "Check out our latest drop at wildbeaver.in!";
    const resolvedOfferDetails =
      sanitizeParam(offerDetails) || "Shop now at wildbeaver.in";
    const resolvedCouponCode =
      sanitizeParam(couponCode) || "No code needed";

    const defaultPromoImage =
      process.env.WHATSAPP_PROMO_DEFAULT_IMAGE_URL?.trim() ||
      "https://www.wildbeaver.in/images/hero-poster.jpg";
    const resolvedHeaderImage =
      imageUrl && /^https?:\/\//i.test(imageUrl) ? imageUrl : defaultPromoImage;

    const db = getAdminDb();
    const recipients: Array<{ name: string; phone: string }> = [];
    const seenPhones = new Set<string>();

    const pushRecipient = (rawName: string, rawPhone: string) => {
      const normalized = normalizePhoneE164("+91", rawPhone);
      if (!normalized || seenPhones.has(normalized)) return false;
      seenPhones.add(normalized);
      const firstName =
        String(rawName || "Friend")
          .trim()
          .split(/\s+/)[0] || "Friend";
      recipients.push({ name: firstName, phone: normalized });
      return true;
    };

    if (testPhone) {
      if (!pushRecipient("Friend", testPhone)) {
        return NextResponse.json({ error: "Invalid test phone number." }, { status: 400 });
      }
    } else if (audience === "imported") {
      for (const item of customRecipients) {
        const rawPhone = String(item?.phone || "").trim();
        if (!rawPhone) continue;
        pushRecipient(String(item?.name || "Friend"), rawPhone);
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
        const phone = String(u.phone || u.normalizedPhone || "").trim();
        if (!phone) return;
        if (audience === "selected" && !customerIds.includes(docSnap.id)) return;
        if (audience === "with_orders" && (orderCounts.get(docSnap.id) || 0) < 1) return;
        if (audience === "repeat" && (orderCounts.get(docSnap.id) || 0) < 2) return;
        pushRecipient(String(u.displayName || u.name || "Friend"), phone);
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
      const bodyParameters = includeOfferSection
        ? [
            { type: "text", text: sanitizeParam(r.name) || "Friend" },
            { type: "text", text: resolvedMessage },
            { type: "text", text: resolvedOfferDetails },
            { type: "text", text: resolvedCouponCode },
          ]
        : [
            { type: "text", text: sanitizeParam(r.name) || "Friend" },
            { type: "text", text: resolvedMessage },
          ];

      const components: Array<Record<string, unknown>> = [
        {
          type: "header",
          parameters: [{ type: "image", image: { link: resolvedHeaderImage } }],
        },
        {
          type: "body",
          parameters: bodyParameters,
        },
      ];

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
        let errDetail = txt.slice(0, 180);
        try {
          const parsed = JSON.parse(txt) as {
            error?: { code?: number; message?: string; error_data?: { details?: string } };
          };
          if (parsed?.error) {
            errDetail = `#${parsed.error.code || ""} ${
              parsed.error.error_data?.details || parsed.error.message || errDetail
            }`;
          }
        } catch {
          // keep raw slice
        }
        if (errors.length < 5) errors.push(`${r.phone}: ${errDetail}`);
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
