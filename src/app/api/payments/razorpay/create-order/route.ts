import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const keyId =
      process.env.RAZORPAY_KEY_ID?.trim() ||
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (!keyId || !keySecret) {
      return NextResponse.json(
        {
          error:
            "Razorpay keys are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local and Vercel Environment Variables.",
        },
        { status: 500 }
      );
    }

    const body = (await req.json()) as {
      amount?: number;
      receipt?: string;
      notes?: Record<string, string>;
    };

    const amountInr = Number(body.amount);
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      return NextResponse.json(
        { error: "Invalid order amount for Razorpay payment." },
        { status: 400 }
      );
    }

    const amountPaise = Math.round(amountInr * 100);
    const receipt = String(body.receipt || `wb_${Date.now()}`).slice(0, 40);
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
        notes: body.notes || {},
      }),
    });

    const rawText = await rzpRes.text();
    let rzpData: {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string; reason?: string };
    } = {};
    try {
      rzpData = rawText ? JSON.parse(rawText) : {};
    } catch {
      rzpData = {};
    }

    if (!rzpRes.ok || !rzpData.id) {
      return NextResponse.json(
        {
          error:
            rzpData.error?.description ||
            `Razorpay order creation failed (${rzpRes.status}).`,
        },
        { status: rzpRes.status >= 400 ? rzpRes.status : 500 }
      );
    }

    return NextResponse.json({
      razorpayOrderId: rzpData.id,
      amount: rzpData.amount || amountPaise,
      currency: rzpData.currency || "INR",
      keyId,
    });
  } catch (err) {
    console.error("[razorpay/create-order] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Unable to initialize Razorpay payment." },
      { status: 500 }
    );
  }
}
