import { NextResponse } from "next/server";
import { getAdminDb, verifyBearerToken } from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const db = getAdminDb();
    const snap = await db
      .collection("whatsapp_contact_lists")
      .orderBy("createdAt", "desc")
      .get();

    const lists = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));

    return NextResponse.json({ lists });
  } catch (err) {
    console.error("[whatsapp/contacts GET] error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to load contact lists." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const body = (await req.json()) as {
      id?: string;
      listName?: string;
      contacts?: Array<{ name?: string; phone?: string }>;
      createdAt?: string;
    };

    const id = String(body.id || `list_${Date.now()}`).trim();
    const listName = String(body.listName || "Imported Contacts").trim();
    const rawContacts = Array.isArray(body.contacts) ? body.contacts : [];
    const contacts = rawContacts
      .map((c) => ({
        name: String(c?.name || "Friend").trim() || "Friend",
        phone: String(c?.phone || "").trim(),
      }))
      .filter((c) => c.phone.length >= 8);

    const record = {
      id,
      listName,
      contacts,
      createdAt: String(body.createdAt || new Date().toISOString()),
      updatedAt: new Date().toISOString(),
      updatedBy: caller.email || caller.uid,
    };

    const db = getAdminDb();
    await db.collection("whatsapp_contact_lists").doc(id).set(record, { merge: true });

    return NextResponse.json({ ok: true, list: record });
  } catch (err) {
    console.error("[whatsapp/contacts POST] error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to save contact list." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json({ error: "Missing list id." }, { status: 400 });
    }

    const db = getAdminDb();
    await db.collection("whatsapp_contact_lists").doc(id).delete();

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[whatsapp/contacts DELETE] error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to delete contact list." },
      { status: 500 }
    );
  }
}
