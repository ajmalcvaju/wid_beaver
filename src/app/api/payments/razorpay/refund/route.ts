import { NextResponse } from "next/server";
import { getAdminDb, verifyBearerToken } from "@/lib/server/firebaseAdmin";
import { issueRazorpayRefund, getRazorpayConfig } from "@/lib/server/razorpay";

export const runtime = "nodejs";

/**
 * POST /api/payments/razorpay/refund/
 * Admin-only: Issues a full or partial refund via Razorpay API and syncs matching Firestore order & payment docs.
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
      paymentId?: string;
      amountInr?: number;
      fullAmountInr?: number;
      speed?: "normal" | "optimum";
      reason?: string;
      orderNumber?: string;
    };

    const paymentId = String(body.paymentId || "").trim();
    if (!paymentId || !paymentId.startsWith("pay_")) {
      return NextResponse.json(
        { error: "A valid Razorpay payment ID (pay_...) is required." },
        { status: 400 }
      );
    }

    const amountInr =
      body.amountInr !== undefined && body.amountInr !== null
        ? Number(body.amountInr)
        : undefined;
    if (amountInr !== undefined && (!Number.isFinite(amountInr) || amountInr <= 0)) {
      return NextResponse.json(
        { error: "Refund amount must be greater than ₹0." },
        { status: 400 }
      );
    }

    const refund = await issueRazorpayRefund({
      paymentId,
      amountInr,
      speed: body.speed === "optimum" ? "optimum" : "normal",
      reason: body.reason?.trim() || "Refund issued from WildBeaver Admin",
      orderNumber: body.orderNumber?.trim(),
    });

    const refundedInr = Math.round((refund.amount || 0) / 100);
    const isFullRefund =
      !amountInr ||
      (body.fullAmountInr !== undefined && refundedInr >= body.fullAmountInr);
    const nextStatus = isFullRefund ? "refunded" : "partially_refunded";
    const nowIso = new Date().toISOString();

    // Sync matching Firestore orders & payments (best-effort)
    let syncedOrderNumber: string | null = body.orderNumber || null;
    try {
      const db = getAdminDb();

      // Match orders by paymentTransactionId
      const orderSnap = await db
        .collection("orders")
        .where("paymentTransactionId", "==", paymentId)
        .get();

      for (const orderDoc of orderSnap.docs) {
        const prev = orderDoc.data();
        const prevRefund = Number(prev.refundAmount || 0);
        const totalRefund = prevRefund + refundedInr;
        const orderTotal = Number(prev.total || 0);
        const computedStatus =
          orderTotal > 0 && totalRefund >= orderTotal
            ? "refunded"
            : "partially_refunded";

        syncedOrderNumber = String(prev.orderNumber || orderDoc.id);
        await orderDoc.ref.set(
          {
            refundAmount: totalRefund,
            paymentStatus: computedStatus,
            status: computedStatus,
            razorpayRefundId: refund.id,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }

      // Match payment records by transactionId
      const paySnap = await db
        .collection("payments")
        .where("transactionId", "==", paymentId)
        .get();

      for (const payDoc of paySnap.docs) {
        const prev = payDoc.data();
        const prevRefund = Number(prev.refundAmount || 0);
        const totalRefund = prevRefund + refundedInr;
        const payAmount = Number(prev.amount || 0);
        const computedStatus =
          payAmount > 0 && totalRefund >= payAmount
            ? "refunded"
            : "partially_refunded";

        await payDoc.ref.set(
          {
            refundAmount: totalRefund,
            paymentStatus: computedStatus,
            notes: `${prev.notes ? `${prev.notes} | ` : ""}Razorpay refund ${refund.id} (${refundedInr} INR)`,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }

      // Write admin audit log
      const logId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await db.doc(`adminAuditLogs/${logId}`).set({
        id: logId,
        action: "refund_processed",
        adminUid: caller.uid,
        targetId: paymentId,
        targetType: "payment",
        previousValue: "captured",
        newValue: `${nextStatus} (${refund.id} · ₹${refundedInr})`,
        remarks: body.reason?.trim() || "Razorpay refund issued from admin panel",
        timestamp: nowIso,
      });
    } catch (syncErr) {
      console.warn("[razorpay/refund] Firestore sync warning:", syncErr);
    }

    return NextResponse.json({
      success: true,
      mode: getRazorpayConfig().mode,
      refund,
      refundedInr,
      syncedOrderNumber,
    });
  } catch (err) {
    console.error("[razorpay/refund] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Unable to issue Razorpay refund." },
      { status: 500 }
    );
  }
}
