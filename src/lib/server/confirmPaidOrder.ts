import { getAdminDb } from "@/lib/server/firebaseAdmin";
import type {
  InventoryMovement,
  Order,
  OrderStatus,
  Product,
} from "@/types/ecommerce";

const ALREADY_ADVANCED_STATUSES: OrderStatus[] = [
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "return_requested",
  "return_approved",
  "return_rejected",
  "pickup_scheduled",
  "return_in_transit",
  "return_received",
  "returned",
  "partially_refunded",
  "refunded",
];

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

/**
 * Confirms a Razorpay-paid order in Firestore, records the payment document,
 * and atomically deducts variant inventory (idempotent).
 */
export async function confirmPaidRazorpayOrder(params: {
  orderId?: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  actor: "razorpay_verify" | "razorpay_webhook";
}): Promise<Order | null> {
  const db = getAdminDb();

  let orderDocRef = params.orderId ? db.doc(`orders/${params.orderId}`) : null;
  let orderSnap = orderDocRef ? await orderDocRef.get() : null;

  if (!orderSnap || !orderSnap.exists) {
    // Fallback lookup by Razorpay order ID (essential for webhooks)
    const byProvider = await db
      .collection("orders")
      .where("paymentProviderOrderId", "==", params.razorpayOrderId)
      .limit(1)
      .get();
    if (!byProvider.empty) {
      orderSnap = byProvider.docs[0];
      orderDocRef = orderSnap.ref;
    }
  }

  if (!orderSnap || !orderSnap.exists || !orderDocRef) {
    return null;
  }

  const existing = {
    id: orderSnap.id,
    ...(orderSnap.data() as Omit<Order, "id"> & {
      inventoryDeducted?: boolean;
    }),
  };

  const nowIso = new Date().toISOString();
  const nextStatus: OrderStatus = ALREADY_ADVANCED_STATUSES.includes(
    existing.status
  )
    ? existing.status
    : "confirmed";

  const statusHistory = Array.isArray(existing.statusHistory)
    ? [...existing.statusHistory]
    : [];

  if (existing.paymentStatus !== "paid") {
    statusHistory.push({
      previousStatus: existing.status,
      newStatus: nextStatus,
      changedBy: params.actor,
      changedAt: nowIso,
      remarks: `Razorpay payment captured (${params.razorpayPaymentId})`,
    });
  }

  const updatedFields = stripUndefinedDeep({
    paymentStatus: "paid" as const,
    status: nextStatus,
    paymentGateway: "razorpay",
    paymentProviderOrderId: params.razorpayOrderId,
    paymentTransactionId: params.razorpayPaymentId,
    paymentReferenceId: params.razorpayPaymentId,
    amountPaid: existing.total,
    amountPending: 0,
    paymentDate: existing.paymentDate || nowIso,
    statusHistory,
    updatedAt: nowIso,
  });

  await orderDocRef.set(updatedFields, { merge: true });

  // Create or update matching payment record (idempotent by orderId)
  const paymentDocId = `pay-${existing.id}`;
  await db.doc(`payments/${paymentDocId}`).set(
    stripUndefinedDeep({
      id: paymentDocId,
      paymentId: params.razorpayPaymentId,
      orderId: existing.id,
      orderNumber: existing.orderNumber,
      customerId: existing.userId || "guest",
      customerName: existing.shippingAddress?.fullName || "Customer",
      customerPhone: existing.shippingAddress?.phone || "",
      transactionId: params.razorpayPaymentId,
      gatewayReference: params.razorpayOrderId,
      paymentMethod: "online",
      paymentGateway: "razorpay",
      amount: existing.total,
      amountPaid: existing.total,
      refundAmount: existing.refundAmount || 0,
      currency: "INR",
      paymentStatus: "paid",
      paymentDate: nowIso,
      createdAt: existing.createdAt || nowIso,
      updatedAt: nowIso,
    }),
    { merge: true }
  );

  // Atomically deduct inventory once per order
  if (!existing.inventoryDeducted) {
    try {
      const itemsByProduct = new Map<string, Order["items"]>();
      for (const item of existing.items || []) {
        if (!item.productId || !item.quantity) continue;
        const list = itemsByProduct.get(item.productId) || [];
        list.push(item);
        itemsByProduct.set(item.productId, list);
      }

      const movements: InventoryMovement[] = [];
      for (const [productId, items] of itemsByProduct.entries()) {
        const prodRef = db.doc(`products/${productId}`);
        await db.runTransaction(async (tx) => {
          const prodSnap = await tx.get(prodRef);
          if (!prodSnap.exists) return;
          const prod = {
            id: prodSnap.id,
            ...(prodSnap.data() as Omit<Product, "id">),
          };
          const variants = Array.isArray(prod.variants)
            ? prod.variants.map((v) => ({ ...v }))
            : [];

          let changed = false;
          for (const item of items) {
            const idx = variants.findIndex(
              (v) =>
                (item.variantId && v.id === item.variantId) ||
                (item.sku && v.sku === item.sku) ||
                (v.size === item.size &&
                  v.color.toLowerCase() === (item.color || "").toLowerCase())
            );
            if (idx === -1) continue;
            const prev = Number(variants[idx].inventory || 0);
            const qty = Math.max(0, Math.trunc(Number(item.quantity || 0)));
            const next = Math.max(0, prev - qty);
            variants[idx] = { ...variants[idx], inventory: next };
            changed = true;
            movements.push({
              id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              productId: prod.id,
              productName: prod.name,
              variantId: variants[idx].id,
              sku: variants[idx].sku,
              size: variants[idx].size,
              type: "order_confirmed",
              quantityDelta: next - prev,
              previousAvailable: prev,
              newAvailable: next,
              orderId: existing.id,
              reason: `Online order ${existing.orderNumber} paid (${params.razorpayPaymentId})`,
              actorUid: params.actor,
              createdAt: nowIso,
            });
          }

          if (changed) {
            tx.set(prodRef, { variants, updatedAt: nowIso }, { merge: true });
          }
        });
      }

      if (movements.length > 0) {
        const batch = db.batch();
        for (const mv of movements) {
          batch.set(db.doc(`inventory_movements/${mv.id}`), mv);
        }
        await batch.commit();
      }

      await orderDocRef.set(
        { inventoryDeducted: true, updatedAt: nowIso },
        { merge: true }
      );
    } catch (invErr) {
      console.warn("[confirmPaidRazorpayOrder] Inventory deduction warning:", invErr);
    }
  }

  return {
    ...existing,
    ...updatedFields,
  };
}
