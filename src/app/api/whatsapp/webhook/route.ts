import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebaseAdmin";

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
            statuses?: Array<{ id?: string; status?: string }>;
          };
        }>;
      }>;
    };

    const statuses = body?.entry?.[0]?.changes?.[0]?.value?.statuses || [];
    if (statuses.length > 0) {
      const db = getAdminDb();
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
    }

    return NextResponse.json({ received: true }, { status: 200 });
  } catch (err) {
    console.error("[whatsapp/webhook] error:", err);
    return NextResponse.json({ received: true }, { status: 200 });
  }
}
