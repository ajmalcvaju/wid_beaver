import { NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/server/firebaseAdmin";
import {
  fetchRazorpayOnDemandSettlements,
  fetchRazorpayPayments,
  fetchRazorpayRefunds,
  fetchRazorpaySettlements,
  getRazorpayConfig,
} from "@/lib/server/razorpay";

export const runtime = "nodejs";

/**
 * GET /api/payments/razorpay/admin/
 * Admin-only: Fetches live Razorpay payments, refunds, and settlements directly from Razorpay API.
 */
export async function GET(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json(
        { error: "Admin privileges required." },
        { status: 403 }
      );
    }

    const config = getRazorpayConfig();
    if (config.mode === "unconfigured") {
      return NextResponse.json({
        mode: "unconfigured",
        keyIdMasked: config.keyIdMasked,
        payments: [],
        refunds: [],
        settlements: [],
        error:
          "Razorpay keys are not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local & Vercel.",
      });
    }

    const [paymentsRes, refundsRes, settlementsRes, onDemandRes] =
      await Promise.allSettled([
        fetchRazorpayPayments(40),
        fetchRazorpayRefunds(30),
        fetchRazorpaySettlements(20),
        fetchRazorpayOnDemandSettlements(20),
      ]);

    const payments =
      paymentsRes.status === "fulfilled" ? paymentsRes.value : [];
    const refunds =
      refundsRes.status === "fulfilled" ? refundsRes.value : [];
    const settlements =
      settlementsRes.status === "fulfilled" ? settlementsRes.value : [];
    const onDemandSettlements =
      onDemandRes.status === "fulfilled" ? onDemandRes.value : [];

    const warnings: string[] = [];
    if (paymentsRes.status === "rejected") {
      warnings.push(`Payments: ${(paymentsRes.reason as Error)?.message || "failed"}`);
    }
    if (refundsRes.status === "rejected") {
      warnings.push(`Refunds: ${(refundsRes.reason as Error)?.message || "failed"}`);
    }
    if (settlementsRes.status === "rejected") {
      // Settlements API may return empty/error in test mode — keep non-fatal
      warnings.push(`Settlements: ${(settlementsRes.reason as Error)?.message || "unavailable"}`);
    }

    return NextResponse.json({
      mode: config.mode,
      keyIdMasked: config.keyIdMasked,
      payments,
      refunds,
      settlements,
      onDemandSettlements,
      warnings,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[razorpay/admin] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to fetch Razorpay data." },
      { status: 500 }
    );
  }
}
