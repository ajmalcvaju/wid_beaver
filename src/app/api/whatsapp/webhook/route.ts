import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebaseAdmin";
import { estimateIndiaMessageCost } from "@/lib/server/whatsappBilling";

export const runtime = "nodejs";

/**
 * GET /api/whatsapp/webhook
 * Meta WhatsApp Cloud API webhook verification handshake.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expectedToken =
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || "wildbeaver_wa_verify";

  if (mode === "subscribe" && token === expectedToken && challenge) {
    return new Response(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }

  return new Response("Forbidden", { status: 403 });
}

/**
 * POST /api/whatsapp/webhook
 * Receives delivery / read / failed status updates and incoming message events from Meta.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            statuses?: Array<{
              id?: string;
              status?: string;
              recipient_id?: string;
              timestamp?: string;
              pricing?: {
                billable?: boolean;
                pricing_model?: string;
                category?: string;
                type?: string;
              };
              errors?: Array<{
                code?: number;
                title?: string;
                message?: string;
                error_data?: { details?: string };
              }>;
            }>;
          };
        }>;
      }>;
    };

    const statuses = body?.entry?.[0]?.changes?.[0]?.value?.statuses || [];
    if (statuses.length > 0) {
      const db = getAdminDb();
      const nowIso = new Date().toISOString();

      for (const st of statuses) {
        if (!st.id || !st.status) continue;

        // 1. Update existing notification_logs if present
        const logs = await db
          .collection("notification_logs")
          .where("wamid", "==", st.id)
          .limit(1)
          .get();
        if (!logs.empty) {
          await logs.docs[0].ref.update({
            status: st.status,
            updatedAt: nowIso,
          });
        }

        // 2. Record per-message billing / status event (idempotent by wamid)
        const pricing = st.pricing;
        const firstErr = Array.isArray(st.errors) && st.errors.length > 0 ? st.errors[0] : null;
        const costInfo = pricing
          ? estimateIndiaMessageCost(pricing.category, pricing.billable)
          : null;

        const docId = st.id.replace(/[/\\#?]/g, "_");
        const eventPayload: Record<string, unknown> = {
          wamid: st.id,
          status: st.status,
          recipientPhone: st.recipient_id || "",
          metaTimestamp: st.timestamp || null,
          updatedAt: nowIso,
          serverUpdatedAt: FieldValue.serverTimestamp(),
        };

        if (pricing && costInfo) {
          eventPayload.billable = pricing.billable !== false;
          eventPayload.category = costInfo.category;
          eventPayload.pricingModel = pricing.pricing_model || "PMP";
          eventPayload.pricingType = pricing.type || (pricing.billable === false ? "FREE" : "REGULAR");
          eventPayload.baseCostInr = costInfo.baseCostInr;
          eventPayload.gstInr = costInfo.gstInr;
          eventPayload.totalCostInr = costInfo.totalCostInr;
        }

        if (firstErr) {
          eventPayload.errorCode = firstErr.code ?? null;
          eventPayload.errorTitle = firstErr.title || "";
          eventPayload.errorMessage =
            firstErr.error_data?.details || firstErr.message || firstErr.title || "";

          // Flag Meta insufficient balance / billing payment issue (code 131042)
          if (Number(firstErr.code) === 131042) {
            await db.doc("settings/whatsapp_wallet").set(
              {
                lastBillingError: {
                  code: 131042,
                  title: firstErr.title || "Business eligibility / payment issue",
                  message:
                    firstErr.error_data?.details ||
                    firstErr.message ||
                    "Meta rejected message due to insufficient wallet balance or billing issue.",
                  at: nowIso,
                },
                updatedAt: nowIso,
              },
              { merge: true }
            );
          }
        }

        await db
          .collection("whatsapp_billing_events")
          .doc(docId)
          .set(
            {
              createdAt: nowIso,
              ...eventPayload,
            },
            { merge: true }
          );
      }
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (err) {
    console.error("[whatsapp/webhook] error:", err);
    return NextResponse.json({ received: true }, { status: 200 });
  }
}
