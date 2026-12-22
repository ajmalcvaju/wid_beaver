import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  where,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./client";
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

export interface PaginatedPayments {
  items: PaymentRecord[];
  lastDoc: QueryDocumentSnapshot | DocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchPaymentsPage(
  pageSize = 25,
  cursor: QueryDocumentSnapshot | DocumentSnapshot | null = null
): Promise<PaginatedPayments> {
  if (isFirebaseConfigured && db) {
    try {
      const constraints = [
        orderBy("createdAt", "desc"),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(pageSize + 1),
      ];
      const snap = await getDocs(query(collection(db, "payments"), ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      return {
        items: pageDocs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PaymentRecord, "id">),
        })),
        lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
        hasMore,
      };
    } catch {
      // fallback
    }
  }
  return {
    items: readLocal<PaymentRecord[]>(LOCAL_PAYMENTS_KEY, []).slice(0, pageSize),
    lastDoc: null,
    hasMore: false,
  };
}

export async function fetchAllPayments(maxItems = 100): Promise<PaymentRecord[]> {
  const res = await fetchPaymentsPage(maxItems, null);
  return res.items;
}

export async function fetchCustomerPayments(
  customerId: string,
  maxItems = 50
): Promise<PaymentRecord[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(
        query(
          collection(db, "payments"),
          where("customerId", "==", customerId),
          orderBy("createdAt", "desc"),
          limit(maxItems)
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
  if (isFirebaseConfigured && db) {
    const orderRef = doc(db, "orders", params.orderId);
    const snap = await getDoc(orderRef);
    if (!snap.exists()) {
      return { whatsappSent: false, whatsappError: "Order not found." };
    }
    const existing = snap.data() as Order;
    const nowIso = new Date().toISOString();
    const historyEntry = {
      previousStatus: existing.status,
      newStatus: params.status,
      changedBy: params.adminUid,
      changedAt: nowIso,
      remarks: params.remarks || "",
    };

    await setDoc(
      orderRef,
      {
        status: params.status,
        statusHistory: [...(existing.statusHistory || []), historyEntry],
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
      },
      { merge: true }
    );

    // Automatically restore inventory when admin marks order as cancelled, returned, or RTO delivered
    if (
      (params.status === "cancelled" ||
        params.status === "returned" ||
        params.status === "rto_delivered") &&
      auth?.currentUser
    ) {
      try {
        const token = await auth.currentUser.getIdToken();
        await fetch("/api/orders/inventory-sync/", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orderId: params.orderId,
            action: "restore",
            reason:
              params.remarks?.trim() ||
              `Restocked automatically: order marked ${params.status.replace(/_/g, " ")}`,
          }),
        });
      } catch {
        // non-blocking
      }
    }

    if (params.sendWhatsApp !== false && auth?.currentUser) {
      try {
        const idToken = await auth.currentUser.getIdToken();
        const phone = existing.shippingAddress?.phone || "";
        const res = await fetch("/api/whatsapp/order-update/", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            phone,
            orderNumber: existing.orderNumber,
            status: params.status,
            trackingUrl: params.customTrackingUrl || "",
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          whatsappSent?: boolean;
          whatsappError?: string;
        };
        return {
          whatsappSent: data.whatsappSent,
          whatsappError: data.whatsappError,
        };
      } catch (err) {
        return {
          whatsappSent: false,
          whatsappError: (err as Error).message,
        };
      }
    }

    return { whatsappSent: false };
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
  if (isFirebaseConfigured && db) {
    const payRef = doc(db, "payments", params.paymentId);
    const snap = await getDoc(payRef);
    if (!snap.exists()) return;
    const target = snap.data() as PaymentRecord;
    const nowIso = new Date().toISOString();
    const nextPaid = params.amountPaid ?? target.amountPaid;
    const nextRefund = params.refundAmount ?? target.refundAmount;

    await setDoc(
      payRef,
      {
        paymentStatus: params.paymentStatus,
        amountPaid: nextPaid,
        refundAmount: nextRefund,
        notes: params.remarks || target.notes || "",
        updatedAt: nowIso,
      },
      { merge: true }
    );

    if (target.orderId) {
      await setDoc(
        doc(db, "orders", target.orderId),
        {
          paymentStatus: params.paymentStatus,
          amountPaid: nextPaid,
          refundAmount: nextRefund,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }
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
