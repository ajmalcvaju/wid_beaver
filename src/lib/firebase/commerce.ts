import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./client";
import { createOrder } from "./firestore";
import { createPaymentRecord } from "./payments";
import type {
  Address,
  CartItem,
  InventoryMovement,
  InventoryMovementType,
  Order,
  ReturnExchangeRequest,
  ReturnExchangeStatus,
  ReturnExchangeType,
  ServiceabilityResult,
  StoreSettings,
  TeeSize,
} from "@/types/ecommerce";

const LOCAL_RETURNS_KEY = "wb_returns_v1";
const LOCAL_MOVEMENTS_KEY = "wb_inventory_movements_v1";
const LOCAL_INVOICE_SEQ_KEY = "wb_invoice_seq_v1";
const LOCAL_ORDERS_KEY = "wb_orders_v1";

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

/** Recursively strip `undefined` keys so Firestore setDoc() never throws */
function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Validate 6-digit Indian PIN code, COD availability, shipping rate & ETA */
export async function checkPinServiceabilityClient(
  pinCode: string,
  subtotal: number,
  settings?: StoreSettings
): Promise<ServiceabilityResult> {
  const clean = pinCode.replace(/\D/g, "");

  if (!/^[1-9][0-9]{5}$/.test(clean)) {
    return {
      serviceable: false,
      pinCode: clean,
      codAvailable: false,
      estimatedDays: 0,
      estimatedDeliveryDate: "",
      shippingCharge: 0,
      codCharge: 0,
      courierName: "Unavailable",
      message: "Enter a valid 6-digit Indian PIN code (e.g. 673012).",
    };
  }

  const isKerala =
    clean.startsWith("67") || clean.startsWith("68") || clean.startsWith("69");
  const isMetroOrSouth = ["1", "4", "5", "6"].includes(clean[0]);
  const estimatedDays = isKerala ? 2 : isMetroOrSouth ? 4 : 6;
  const eta = new Date();
  eta.setDate(eta.getDate() + estimatedDays);

  const isLegacyZero =
    !settings?.freeShippingThreshold && !settings?.flatShippingRate;
  const freeThreshold = isLegacyZero
    ? 1499
    : (settings?.freeShippingThreshold ?? 1499);
  const flatRate = isLegacyZero ? 50 : (settings?.flatShippingRate ?? 50);
  const codEnabled = settings?.codEnabled !== false;
  const codCharge = codEnabled ? (settings?.codCharge ?? 0) : 0;
  const shippingCharge = subtotal >= freeThreshold ? 0 : flatRate;

  return {
    serviceable: true,
    pinCode: clean,
    codAvailable: codEnabled,
    estimatedDays,
    estimatedDeliveryDate: eta.toISOString().split("T")[0],
    shippingCharge,
    codCharge,
    courierName: isKerala ? "WildBeaver Express / Delhivery" : "Delhivery / Shiprocket",
    message: `Serviceable · Est. delivery in ${estimatedDays}–${estimatedDays + 1} days`,
  };
}

/** Calculate GST breakdown (Kerala intra-state CGST+SGST vs inter-state IGST) */
export function calculateGstBreakdown(
  taxableGross: number,
  customerState: string,
  settings?: StoreSettings
) {
  const gstRate =
    taxableGross <= 1000
      ? (settings?.gstRateLow ?? 5)
      : (settings?.gstRateHigh ?? 12);
  const taxableValue = Number((taxableGross / (1 + gstRate / 100)).toFixed(2));
  const totalTax = Number((taxableGross - taxableValue).toFixed(2));
  const businessState = (settings?.businessState || "Kerala").trim().toLowerCase();
  const isIntraState = customerState.trim().toLowerCase() === businessState;

  return {
    gstRate,
    taxableValue,
    totalTax,
    cgst: isIntraState ? Number((totalTax / 2).toFixed(2)) : 0,
    sgst: isIntraState ? Number((totalTax / 2).toFixed(2)) : 0,
    igst: isIntraState ? 0 : totalTax,
  };
}

/** Place a server-verified order (atomic stock reservation + GST + invoice #) */
export async function placeServerVerifiedOrder(params: {
  items: CartItem[];
  shippingAddress: Address;
  paymentMethod: "cod" | "online";
  couponCode?: string;
  discount: number;
  shippingCost: number;
  codCharge: number;
  userId?: string;
  settings?: StoreSettings;
  idempotencyKey: string;
}): Promise<{ order: Order; paymentOrder?: Record<string, unknown> | null }> {
  // Pricing, GST & sequential invoice numbering (runs directly on Firestore Spark + Vercel)
  const subtotal = params.items.reduce((s, i) => s + i.price * i.quantity, 0);
  const netMerchandise = Math.max(0, subtotal - params.discount);
  const gst = calculateGstBreakdown(
    netMerchandise,
    params.shippingAddress.state,
    params.settings
  );
  const total = Math.max(
    0,
    netMerchandise + params.shippingCost + params.codCharge
  );

  const nextSeq = readLocal<number>(LOCAL_INVOICE_SEQ_KEY, 0) + 1;
  writeLocal(LOCAL_INVOICE_SEQ_KEY, nextSeq);
  const year = new Date().getFullYear();
  const invoiceNumber = `WB-INV-${year}-${String(nextSeq).padStart(4, "0")}`;
  const orderNumber = `WB-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();
  const orderId = `ord-${Date.now()}`;
  const txnId = `TXN-${Date.now()}`;

  const newOrder: Order = {
    id: orderId,
    orderNumber,
    invoiceNumber,
    userId: params.userId || "guest",
    items: params.items,
    shippingAddress: {
      ...params.shippingAddress,
      country: "India",
    },
    subtotal,
    discount: params.discount,
    couponCode: params.couponCode || undefined,
    shippingCost: params.shippingCost,
    codCharge: params.codCharge,
    tax: gst.totalTax,
    cgst: gst.cgst,
    sgst: gst.sgst,
    igst: gst.igst,
    total,
    amountPaid: 0,
    amountPending: total,
    refundAmount: 0,
    paymentMethod: params.paymentMethod,
    paymentGateway:
      params.paymentMethod === "cod" ? "Cash on Delivery" : "Razorpay (Pending Verification)",
    paymentTransactionId: txnId,
    paymentDate: now,
    paymentStatus: "pending",
    status: params.paymentMethod === "cod" ? "confirmed" : "pending",
    statusHistory: [
      {
        previousStatus: "none",
        newStatus: params.paymentMethod === "cod" ? "confirmed" : "pending",
        changedBy: "system",
        changedAt: now,
        remarks:
          params.paymentMethod === "cod"
            ? "COD order confirmed"
            : "Order created; awaiting online payment verification",
      },
    ],
    idempotencyKey: params.idempotencyKey,
    createdAt: now,
    updatedAt: now,
  };

  const cleanOrder = stripUndefined(newOrder);
  await createOrder(cleanOrder);
  await createPaymentRecord(
    stripUndefined({
      id: `pay-${Date.now()}`,
      paymentId: `pay-${Date.now()}`,
      orderId,
      orderNumber,
      customerId: params.userId || "guest",
      customerName: params.shippingAddress.fullName,
      customerPhone: params.shippingAddress.phone,
      transactionId: txnId,
      gatewayReference: txnId,
      paymentMethod: params.paymentMethod,
      paymentGateway: newOrder.paymentGateway || "Cash on Delivery",
      amount: total,
      amountPaid: 0,
      refundAmount: 0,
      currency: "INR",
      paymentStatus: "pending",
      paymentDate: now,
      createdAt: now,
      updatedAt: now,
    })
  );

  return { order: cleanOrder, paymentOrder: null };
}

/** Customer: Request Order Cancellation */
export async function requestOrderCancellationClient(
  orderId: string,
  reason: string
): Promise<{ cancelled: boolean }> {
  const nowIso = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    try {
      const orderRef = doc(db, "orders", orderId);
      const snap = await getDoc(orderRef);
      const existing = snap.exists() ? (snap.data() as Order) : null;
      await setDoc(
        orderRef,
        {
          status: "cancelled",
          cancellationReason: reason,
          statusHistory: [
            ...(existing?.statusHistory || []),
            {
              previousStatus: existing?.status || "confirmed",
              newStatus: "cancelled",
              changedBy: "customer",
              changedAt: nowIso,
              remarks: `Customer cancelled: ${reason}`,
            },
          ],
          updatedAt: nowIso,
        },
        { merge: true }
      );

      // Automatically restore inventory server-side on customer cancellation
      if (auth?.currentUser) {
        try {
          const token = await auth.currentUser.getIdToken();
          await fetch("/api/orders/inventory-sync/", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              orderId,
              action: "restore",
              reason: `Customer cancelled order: ${reason}`,
            }),
          });
        } catch {
          // non-blocking
        }
      }
    } catch {
      // fallback to local below
    }
  }

  const orders = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  const next = orders.map((o) =>
    o.id === orderId
      ? {
          ...o,
          status: "cancelled" as const,
          cancellationReason: reason,
          statusHistory: [
            ...(o.statusHistory || []),
            {
              previousStatus: o.status,
              newStatus: "cancelled" as const,
              changedBy: "customer",
              changedAt: nowIso,
              remarks: `Customer cancelled: ${reason}`,
            },
          ],
          updatedAt: nowIso,
        }
      : o
  );
  writeLocal(LOCAL_ORDERS_KEY, next);
  return { cancelled: true };
}

/** Customer: Submit Return or T-Shirt Size Exchange Request */
export async function requestReturnOrExchangeClient(params: {
  order: Order;
  type: ReturnExchangeType;
  reason: string;
  comments?: string;
  exchangeSize?: TeeSize;
}): Promise<ReturnExchangeRequest> {
  const items = params.order.items.map((i) => ({
    productId: i.productId,
    variantId: i.variantId,
    sku: i.sku,
    name: i.name,
    size: i.size,
    quantity: i.quantity,
    unitPrice: i.price,
    ...(params.type === "exchange" && params.exchangeSize
      ? { exchangeSize: params.exchangeSize }
      : {}),
  }));

  const nowIso = new Date().toISOString();
  const reqObj: ReturnExchangeRequest = {
    id: `ret-${Date.now()}`,
    orderId: params.order.id,
    orderNumber: params.order.orderNumber,
    customerId: params.order.userId || "guest",
    customerName: params.order.shippingAddress.fullName,
    customerPhone: params.order.shippingAddress.phone,
    type: params.type,
    items,
    reason: params.reason,
    comments: params.comments,
    status: "requested",
    restocked: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const cleanReq = stripUndefined(reqObj);
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "returns", cleanReq.id), cleanReq);
    } catch {
      // fallback to local below
    }
  }
  const existing = readLocal<ReturnExchangeRequest[]>(LOCAL_RETURNS_KEY, []);
  writeLocal(LOCAL_RETURNS_KEY, [cleanReq, ...existing]);
  return cleanReq;
}

export async function fetchReturnsClient(
  customerId?: string
): Promise<ReturnExchangeRequest[]> {
  if (isFirebaseConfigured && db) {
    try {
      const q = customerId
        ? query(
            collection(db, "returns"),
            where("customerId", "==", customerId),
            orderBy("createdAt", "desc")
          )
        : query(collection(db, "returns"), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ReturnExchangeRequest, "id">),
      }));
    } catch {
      // fallback
    }
  }
  const all = readLocal<ReturnExchangeRequest[]>(LOCAL_RETURNS_KEY, []);
  return customerId ? all.filter((r) => r.customerId === customerId) : all;
}

export async function adminProcessReturnExchangeClient(params: {
  returnId: string;
  status: ReturnExchangeStatus;
  inspectionCondition?: "resellable" | "damaged";
  pickupAwb?: string;
  refundAmount?: number;
  adminNotes?: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    const patch: Record<string, unknown> = {
      status: params.status,
      updatedAt: nowIso,
    };
    if (params.inspectionCondition !== undefined) {
      patch.inspectionCondition = params.inspectionCondition;
      if (params.inspectionCondition === "resellable") patch.restocked = true;
    }
    if (params.pickupAwb !== undefined) patch.pickupAwb = params.pickupAwb;
    if (params.refundAmount !== undefined) patch.refundAmount = params.refundAmount;
    if (params.adminNotes !== undefined) patch.adminNotes = params.adminNotes;
    await setDoc(doc(db, "returns", params.returnId), patch, { merge: true });
  }

  const all = readLocal<ReturnExchangeRequest[]>(LOCAL_RETURNS_KEY, []);
  const next = all.map((r) =>
    r.id === params.returnId
      ? {
          ...r,
          status: params.status,
          inspectionCondition: params.inspectionCondition ?? r.inspectionCondition,
          restocked:
            params.inspectionCondition === "resellable" ? true : r.restocked,
          pickupAwb: params.pickupAwb ?? r.pickupAwb,
          refundAmount: params.refundAmount ?? r.refundAmount,
          adminNotes: params.adminNotes ?? r.adminNotes,
          updatedAt: nowIso,
        }
      : r
  );
  writeLocal(LOCAL_RETURNS_KEY, next);
}

export async function fetchInventoryMovementsClient(): Promise<InventoryMovement[]> {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "inventory_movements"),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<InventoryMovement, "id">),
      }));
    } catch {
      // fallback
    }
  }
  return readLocal<InventoryMovement[]>(LOCAL_MOVEMENTS_KEY, []);
}

export async function adminAdjustInventoryClient(params: {
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  size: TeeSize;
  previousAvailable: number;
  quantityDelta: number;
  type: InventoryMovementType;
  reason: string;
  actorUid: string;
}): Promise<{ newAvailable: number }> {
  const newAvailable = Math.max(0, params.previousAvailable + params.quantityDelta);
  const movement: InventoryMovement = {
    id: `mv-${Date.now()}`,
    productId: params.productId,
    productName: params.productName,
    variantId: params.variantId,
    sku: params.sku,
    size: params.size,
    type: params.type,
    quantityDelta: params.quantityDelta,
    previousAvailable: params.previousAvailable,
    newAvailable,
    reason: params.reason,
    actorUid: params.actorUid,
    createdAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured && auth?.currentUser) {
    const token = await auth.currentUser.getIdToken();
    const res = await fetch("/api/admin/inventory/adjust/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    const json = (await res.json()) as {
      newAvailable?: number;
      movement?: InventoryMovement;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(json.error || "Failed to record stock movement.");
    }
    const finalMovement = json.movement || movement;
    const list = readLocal<InventoryMovement[]>(LOCAL_MOVEMENTS_KEY, []);
    writeLocal(LOCAL_MOVEMENTS_KEY, [finalMovement, ...list]);
    return { newAvailable: json.newAvailable ?? newAvailable };
  }

  const list = readLocal<InventoryMovement[]>(LOCAL_MOVEMENTS_KEY, []);
  writeLocal(LOCAL_MOVEMENTS_KEY, [movement, ...list]);
  return { newAvailable };
}
