import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions, isFirebaseConfigured } from "./client";
import { appendLocalAuditLog } from "./customers";
import type {
  Order,
  OrderStatus,
  PaymentRecord,
  PaymentStatus,
} from "@/types/ecommerce";

const LOCAL_PAYMENTS_KEY = "wb_payments_v1";
const LOCAL_ORDERS_KEY = "wb_orders_v1";

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export async function createPaymentRecord(
  payment: PaymentRecord
): Promise<PaymentRecord> {
  if (isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "payments", payment.id), payment);
    } catch {
      // Non-admin customers rely on backend webhook/admin for payment writes under strict rules
    }
  }
  const current = readLocal<PaymentRecord[]>(LOCAL_PAYMENTS_KEY, []);
  if (!current.some((p) => p.transactionId === payment.transactionId)) {
    writeLocal(LOCAL_PAYMENTS_KEY, [payment, ...current]);
  }
  return payment;
}

export async function fetchAllPayments(): Promise<PaymentRecord[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(
        query(collection(db, "payments"), orderBy("createdAt", "desc"))
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PaymentRecord, "id">),
      }));
    } catch {
      // fallback
    }
  }
  return readLocal<PaymentRecord[]>(LOCAL_PAYMENTS_KEY, []);
}

export async function fetchCustomerPayments(
  customerId: string
): Promise<PaymentRecord[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(
        query(
          collection(db, "payments"),
          where("customerId", "==", customerId),
          orderBy("createdAt", "desc")
        )
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PaymentRecord, "id">),
      }));
    } catch {
      // fallback
    }
  }
  return readLocal<PaymentRecord[]>(LOCAL_PAYMENTS_KEY, []).filter(
    (p) => p.customerId === customerId
  );
}

/** Admin: Update Order Status (Independent of Payment Status!) + Audit Log + WhatsApp Tracking */
export async function adminUpdateOrderStatusClient(params: {
  orderId: string;
  status: OrderStatus;
  remarks?: string;
  trackingNumber?: string;
  shippingCarrier?: string;
  estimatedDeliveryDate?: string;
  sendWhatsApp?: boolean;
  customTrackingUrl?: string;
  adminUid: string;
}): Promise<{ whatsappSent?: boolean; whatsappError?: string }> {
  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<
      Record<string, unknown>,
      { whatsappSent?: boolean; whatsappError?: string }
    >(functions, "adminUpdateOrderStatus");
    const { data } = await fn({
      orderId: params.orderId,
      status: params.status,
      remarks: params.remarks || "",
      trackingNumber: params.trackingNumber,
      shippingCarrier: params.shippingCarrier,
      estimatedDeliveryDate: params.estimatedDeliveryDate,
      sendWhatsApp: params.sendWhatsApp,
      customTrackingUrl: params.customTrackingUrl,
    });
    return {
      whatsappSent: data?.whatsappSent,
      whatsappError: data?.whatsappError,
    };
  }

  const orders = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  const target = orders.find((o) => o.id === params.orderId);
  if (!target) return { whatsappSent: false };

  const nowIso = new Date().toISOString();
  const historyEntry = {
    previousStatus: target.status,
    newStatus: params.status,
    changedBy: params.adminUid,
    changedAt: nowIso,
    remarks: params.remarks || "",
  };

  const next = orders.map((o) =>
    o.id === params.orderId
      ? {
          ...o,
          status: params.status,
          statusHistory: [...(o.statusHistory || []), historyEntry],
          ...(params.trackingNumber !== undefined
            ? { trackingNumber: params.trackingNumber }
            : {}),
          ...(params.shippingCarrier !== undefined
            ? { shippingCarrier: params.shippingCarrier }
            : {}),
          ...(params.estimatedDeliveryDate !== undefined
            ? { estimatedDeliveryDate: params.estimatedDeliveryDate }
            : {}),
          updatedAt: nowIso,
        }
      : o
  );
  writeLocal(LOCAL_ORDERS_KEY, next);

  await appendLocalAuditLog({
    action: "order_status_changed",
    adminUid: params.adminUid,
    targetId: params.orderId,
    targetType: "order",
    previousValue: target.status,
    newValue: params.status,
    remarks: params.remarks,
  });

  return { whatsappSent: false };
}

/** Admin: Update Payment Status / Refund (Independent of Order Status!) + Audit Log */
export async function adminUpdatePaymentStatusClient(params: {
  paymentId: string;
  paymentStatus: PaymentStatus;
  amountPaid?: number;
  refundAmount?: number;
  remarks?: string;
  adminUid: string;
}): Promise<void> {
  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<Record<string, unknown>, Record<string, unknown>>(
      functions,
      "adminUpdatePaymentStatus"
    );
    await fn({
      paymentId: params.paymentId,
      paymentStatus: params.paymentStatus,
      amountPaid: params.amountPaid,
      refundAmount: params.refundAmount,
      remarks: params.remarks || "",
    });
    return;
  }

  const payments = readLocal<PaymentRecord[]>(LOCAL_PAYMENTS_KEY, []);
  const target = payments.find((p) => p.id === params.paymentId);
  if (!target) return;

  const nowIso = new Date().toISOString();
  const nextPaid = params.amountPaid ?? target.amountPaid;
  const nextRefund = params.refundAmount ?? target.refundAmount;

  writeLocal(
    LOCAL_PAYMENTS_KEY,
    payments.map((p) =>
      p.id === params.paymentId
        ? {
            ...p,
            paymentStatus: params.paymentStatus,
            amountPaid: nextPaid,
            refundAmount: nextRefund,
            notes: params.remarks || p.notes,
            updatedAt: nowIso,
          }
        : p
    )
  );

  // Sync ONLY payment fields on the linked order (never modify order.status!)
  const orders = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  writeLocal(
    LOCAL_ORDERS_KEY,
    orders.map((o) =>
      o.id === target.orderId
        ? {
            ...o,
            paymentStatus: params.paymentStatus,
            amountPaid: nextPaid,
            amountPending: Math.max(0, o.total - nextPaid),
            refundAmount: nextRefund,
            updatedAt: nowIso,
          }
        : o
    )
  );

  await appendLocalAuditLog({
    action:
      params.paymentStatus === "refunded" ||
      params.paymentStatus === "partially_refunded"
        ? "refund_processed"
        : "payment_updated",
    adminUid: params.adminUid,
    targetId: params.paymentId,
    targetType: "payment",
    previousValue: target.paymentStatus,
    newValue: params.paymentStatus,
    remarks: params.remarks,
  });
}
