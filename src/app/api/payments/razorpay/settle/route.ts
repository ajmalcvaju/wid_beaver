import { NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/server/firebaseAdmin";
import {
  createRazorpayOnDemandSettlement,
  getRazorpayConfig,
} from "@/lib/server/razorpay";

export const runtime = "nodejs";

/**
 * POST /api/payments/razorpay/settle/
 * Admin-only: Triggers a Razorpay On-Demand Instant Settlement to the linked bank account.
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

    const config = getRazorpayConfig();
    if (config.mode === "unconfigured") {
      return NextResponse.json(
        { error: "Razorpay keys are not configured." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as {
      settleFullBalance?: boolean;
      amountInr?: number;
      description?: string;
    };

    const settleFullBalance = Boolean(body.settleFullBalance);
    const amountInr =
      !settleFullBalance && body.amountInr !== undefined
        ? Number(body.amountInr)
        : undefined;

    if (!settleFullBalance && (!amountInr || !Number.isFinite(amountInr) || amountInr <= 0)) {
      return NextResponse.json(
        { error: "Enter a valid settlement amount in ₹ or select Full Balance." },
        { status: 400 }
      );
    }

    const settlement = await createRazorpayOnDemandSettlement({
      settleFullBalance,
      amountInr,
      description: body.description,
    });

    return NextResponse.json({
      success: true,
      mode: config.mode,
      settlement,
    });
  } catch (err) {
    console.error("[razorpay/settle] Error:", err);
    return NextResponse.json(
      {
        error:
          (err as Error).message ||
          "Unable to initiate instant settlement. Ensure Instant Settlements is enabled on your Razorpay account and your unsettled balance meets the minimum limit.",
      },
      { status: 500 }
    );
  }
}
