import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/server/firebaseAdmin";
import type { Address, CartItem, Order } from "@/types/ecommerce";

export const runtime = "nodejs";

interface OrderDraftInput {
  items: CartItem[];
  shippingAddress: Address;
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingCost: number;
  codCharge?: number;
  tax?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  total: number;
  userId?: string;
  idempotencyKey?: string;
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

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
      orderDraft?: OrderDraftInput;
    };

    const amountInr = Number(body.amount);
    if (!Number.isFinite(amountInr) || amountInr <= 0) {
      return NextResponse.json(
        { error: "Invalid order amount for Razorpay payment." },
        { status: 400 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const year = now.getFullYear();
    const orderId = `ord-${Date.now()}`;
    const orderNumber = `WB-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    const invoiceNumber = `WB-INV-${year}-${String(Date.now()).slice(-4)}`;

    const itemsSummary = (body.orderDraft?.items || [])
      .map((i) => `${i.name} (${i.size}/${i.color}) x${i.quantity}`)
      .join(", ")
      .slice(0, 240);

    const amountPaise = Math.round(amountInr * 100);
    const receipt = String(body.receipt || orderNumber).slice(0, 40);
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpNotes: Record<string, string> = {
      ...(body.notes || {}),
      orderId,
      orderNumber,
      ...(itemsSummary ? { items: itemsSummary } : {}),
    };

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
        notes: rzpNotes,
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

    // Save the pending order to Firestore BEFORE Razorpay modal opens so mobile UPI redirects/tab closures never lose order details
    let savedOrder: Order | null = null;
    if (body.orderDraft && Array.isArray(body.orderDraft.items) && body.orderDraft.items.length > 0) {
      try {
        const db = getAdminDb();
        const draft = body.orderDraft;
        const pendingOrder: Order = stripUndefinedDeep({
          id: orderId,
          orderNumber,
          invoiceNumber,
          userId: draft.userId || "guest",
          items: draft.items,
          shippingAddress: {
            ...draft.shippingAddress,
            country: draft.shippingAddress.country || "India",
          },
          subtotal: draft.subtotal,
          discount: draft.discount || 0,
          couponCode: draft.couponCode || undefined,
          shippingCost: draft.shippingCost || 0,
          codCharge: 0,
          tax: draft.tax || 0,
          cgst: draft.cgst || 0,
          sgst: draft.sgst || 0,
          igst: draft.igst || 0,
          total: amountInr,
          amountPaid: 0,
          amountPending: amountInr,
          refundAmount: 0,
          paymentMethod: "online",
          paymentGateway: "razorpay",
          paymentProviderOrderId: rzpData.id,
          paymentTransactionId: rzpData.id,
          paymentDate: nowIso,
          paymentStatus: "pending",
          status: "pending",
          statusHistory: [
            {
              previousStatus: "none",
              newStatus: "pending",
              changedBy: "system",
              changedAt: nowIso,
              remarks: `Razorpay checkout initiated (${rzpData.id})`,
            },
          ],
          idempotencyKey: draft.idempotencyKey || receipt,
          createdAt: nowIso,
          updatedAt: nowIso,
        });

        await db.doc(`orders/${orderId}`).set(pendingOrder);
        savedOrder = pendingOrder;
      } catch (dbErr) {
        console.error("[razorpay/create-order] Failed to pre-save pending order:", dbErr);
      }
    }

    return NextResponse.json({
      razorpayOrderId: rzpData.id,
      amount: rzpData.amount || amountPaise,
      currency: rzpData.currency || "INR",
      keyId,
      orderId: savedOrder ? orderId : undefined,
      orderNumber: savedOrder ? orderNumber : undefined,
      order: savedOrder || undefined,
    });
  } catch (err) {
    console.error("[razorpay/create-order] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Unable to initialize Razorpay payment." },
      { status: 500 }
    );
  }
}
