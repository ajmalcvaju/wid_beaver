/**
 * Server-only Razorpay REST API v1 client.
 * Works seamlessly with both Test keys (rzp_test_...) and Live keys (rzp_live_...).
 */

export type RazorpayMode = "live" | "test" | "unconfigured";

export interface RazorpayPaymentItem {
  id: string;
  amount: number; // paise
  currency: string;
  status: string; // created | authorized | captured | refunded | failed
  order_id?: string | null;
  method?: string; // upi | card | netbanking | wallet | emi
  amount_refunded: number; // paise
  refund_status?: string | null; // null | partial | full
  captured?: boolean;
  description?: string | null;
  email?: string | null;
  contact?: string | null;
  fee?: number | null; // paise
  tax?: number | null; // paise
  error_code?: string | null;
  error_description?: string | null;
  notes?: Record<string, string> | string[];
  created_at: number; // unix seconds
}

export interface RazorpayRefundItem {
  id: string;
  payment_id: string;
  amount: number; // paise
  currency: string;
  status: string; // pending | processed | failed
  speed_processed?: string;
  speed_requested?: string;
  receipt?: string | null;
  notes?: Record<string, string> | string[];
  created_at: number; // unix seconds
}

export interface RazorpaySettlementItem {
  id: string;
  amount: number; // paise
  status: string; // created | processed | failed
  fees: number; // paise
  tax: number; // paise
  utr?: string | null;
  created_at: number; // unix seconds
}

export interface RazorpayOnDemandSettlementItem {
  id: string;
  amount?: number; // paise
  amount_requested?: number; // paise
  amount_settled?: number; // paise
  amount_pending?: number; // paise
  settle_full_balance?: boolean;
  status: string; // created | initiated | partially_processed | processed | reversed
  fees?: number; // paise
  tax?: number; // paise
  description?: string | null;
  created_at: number; // unix seconds
}

export function getRazorpayConfig(): {
  keyId: string;
  keySecret: string;
  mode: RazorpayMode;
  keyIdMasked: string;
} {
  const keyId =
    process.env.RAZORPAY_KEY_ID?.trim() ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";

  let mode: RazorpayMode = "unconfigured";
  if (keyId && keySecret) {
    mode = keyId.startsWith("rzp_live_") ? "live" : "test";
  }

  const keyIdMasked = keyId
    ? `${keyId.slice(0, 12)}•••${keyId.slice(-4)}`
    : "Not configured";

  return { keyId, keySecret, mode, keyIdMasked };
}

async function razorpayFetch<T>(
  path: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown> } = {}
): Promise<T> {
  const { keyId, keySecret } = getRazorpayConfig();
  if (!keyId || !keySecret) {
    throw new Error(
      "Razorpay keys are not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local and Vercel."
    );
  }

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/json",
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    cache: "no-store",
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-json response
  }

  if (!res.ok) {
    const errObj = data.error as
      | { description?: string; reason?: string; code?: string }
      | undefined;
    const msg =
      errObj?.description ||
      errObj?.reason ||
      `Razorpay API error (${res.status})`;
    throw new Error(msg);
  }

  return data as T;
}

export async function fetchRazorpayPayments(
  count = 30
): Promise<RazorpayPaymentItem[]> {
  const data = await razorpayFetch<{ items?: RazorpayPaymentItem[] }>(
    `/payments?count=${Math.min(100, Math.max(1, count))}`
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchRazorpayRefunds(
  count = 30
): Promise<RazorpayRefundItem[]> {
  const data = await razorpayFetch<{ items?: RazorpayRefundItem[] }>(
    `/refunds?count=${Math.min(100, Math.max(1, count))}`
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchRazorpaySettlements(
  count = 20
): Promise<RazorpaySettlementItem[]> {
  const data = await razorpayFetch<{ items?: RazorpaySettlementItem[] }>(
    `/settlements?count=${Math.min(100, Math.max(1, count))}`
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchRazorpayOnDemandSettlements(
  count = 20
): Promise<RazorpayOnDemandSettlementItem[]> {
  const data = await razorpayFetch<{ items?: RazorpayOnDemandSettlementItem[] }>(
    `/settlements/ondemand?count=${Math.min(100, Math.max(1, count))}`
  );
  return Array.isArray(data.items) ? data.items : [];
}

export async function createRazorpayOnDemandSettlement(params: {
  amountInr?: number;
  settleFullBalance?: boolean;
  description?: string;
}): Promise<RazorpayOnDemandSettlementItem> {
  const payload: Record<string, unknown> = {
    description: params.description?.trim() || "WildBeaver instant settlement",
    notes: {
      source: "wildbeaver_admin",
    },
  };

  if (params.settleFullBalance) {
    payload.settle_full_balance = true;
  } else if (
    params.amountInr &&
    Number.isFinite(params.amountInr) &&
    params.amountInr > 0
  ) {
    payload.amount = Math.round(params.amountInr * 100);
    payload.settle_full_balance = false;
  } else {
    payload.settle_full_balance = true;
  }

  return razorpayFetch<RazorpayOnDemandSettlementItem>(
    `/settlements/ondemand`,
    {
      method: "POST",
      body: payload,
    }
  );
}

export async function issueRazorpayRefund(params: {
  paymentId: string;
  amountInr?: number; // omit for full refund
  speed?: "normal" | "optimum";
  reason?: string;
  orderNumber?: string;
}): Promise<RazorpayRefundItem> {
  const payload: Record<string, unknown> = {
    speed: params.speed || "normal",
    notes: {
      reason: params.reason || "Admin panel refund",
      ...(params.orderNumber ? { orderNumber: params.orderNumber } : {}),
      source: "wildbeaver_admin",
    },
  };

  if (params.amountInr && Number.isFinite(params.amountInr) && params.amountInr > 0) {
    payload.amount = Math.round(params.amountInr * 100); // paise
  }

  return razorpayFetch<RazorpayRefundItem>(
    `/payments/${encodeURIComponent(params.paymentId)}/refund`,
    {
      method: "POST",
      body: payload,
    }
  );
}
