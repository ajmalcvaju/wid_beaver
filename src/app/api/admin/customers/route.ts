import { NextResponse } from "next/server";
import {
  getAdminAuth,
  getAdminDb,
  verifyBearerToken,
} from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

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
      uid?: string;
      action?: "block" | "unblock" | "delete";
      reason?: string;
    };

    const uid = String(body.uid || "").trim();
    const action = body.action;
    const reason = String(body.reason || "").trim();

    if (!uid || !action || !["block", "unblock", "delete"].includes(action)) {
      return NextResponse.json(
        { error: "Valid uid and action (block, unblock, delete) are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const auth = getAdminAuth();
    const userRef = db.doc(`users/${uid}`);
    const userSnap = await userRef.get();
    const prevStatus = userSnap.exists
      ? String(userSnap.data()?.accountStatus || "active")
      : "unknown";
    const nowIso = new Date().toISOString();

    if (action === "block") {
      await userRef.set(
        {
          accountStatus: "blocked",
          blockedReason: reason || "Blocked by admin",
          blockedAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      await auth.updateUser(uid, { disabled: true }).catch(() => {});
      await db.collection("admin_audit_logs").add({
        action: "customer_blocked",
        adminUid: caller.uid,
        targetId: uid,
        targetType: "customer",
        previousValue: prevStatus,
        newValue: "blocked",
        remarks: reason || "Blocked by admin",
        timestamp: nowIso,
      });
      return NextResponse.json({ ok: true, action: "block" });
    }

    if (action === "unblock") {
      await userRef.set(
        {
          accountStatus: "active",
          blockedReason: "",
          blockedAt: "",
          updatedAt: nowIso,
        },
        { merge: true }
      );
      await auth.updateUser(uid, { disabled: false }).catch(() => {});
      await db.collection("admin_audit_logs").add({
        action: "customer_unblocked",
        adminUid: caller.uid,
        targetId: uid,
        targetType: "customer",
        previousValue: prevStatus,
        newValue: "active",
        remarks: reason || "Unblocked by admin",
        timestamp: nowIso,
      });
      return NextResponse.json({ ok: true, action: "unblock" });
    }

    // Permanent delete: remove Firestore user doc + Firebase Auth account
    if (userSnap.exists) {
      await userRef.delete();
    }
    await auth.deleteUser(uid).catch(() => {});
    await db.collection("admin_audit_logs").add({
      action: "customer_deleted",
      adminUid: caller.uid,
      targetId: uid,
      targetType: "customer",
      previousValue: prevStatus,
      newValue: "deleted",
      remarks: reason || "Permanently deleted by admin",
      timestamp: nowIso,
    });

    return NextResponse.json({ ok: true, action: "delete" });
  } catch (err) {
    console.error("[api/admin/customers] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Customer management action failed." },
      { status: 500 }
    );
  }
}
