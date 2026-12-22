import { NextResponse } from "next/server";
import { getAdminDb, verifyBearerToken } from "@/lib/server/firebaseAdmin";
import type {
  InventoryMovement,
  InventoryMovementType,
  Order,
  Product,
} from "@/types/ecommerce";

export const runtime = "nodejs";

/**
 * POST /api/orders/inventory-sync/
 * Server-side atomic inventory deduction (on order placement) and restoration (on cancellation/return).
 * Uses Firebase Admin SDK so regular customers' orders reliably update `products/{id}` even under strict Firestore rules.
 */
export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      orderId?: string;
      action?: "deduct" | "restore";
      reason?: string;
    };

    const orderId = String(body.orderId || "").trim();
    const action = body.action === "restore" ? "restore" : "deduct";
    if (!orderId) {
      return NextResponse.json({ error: "orderId is required." }, { status: 400 });
    }

    const db = getAdminDb();
    const orderRef = db.doc(`orders/${orderId}`);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const order = {
      id: orderSnap.id,
      ...(orderSnap.data() as Omit<Order, "id"> & {
        inventoryDeducted?: boolean;
        inventoryRestored?: boolean;
      }),
    };

    // Only the order's owner or an admin may trigger inventory sync for this order
    if (!caller.isAdmin && order.userId && order.userId !== caller.uid) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    // Idempotency guards — prevent double deduction or double restoration
    if (action === "deduct" && order.inventoryDeducted) {
      return NextResponse.json({ success: true, skipped: true, reason: "already_deducted" });
    }
    if (action === "restore") {
      if (order.inventoryRestored) {
        return NextResponse.json({ success: true, skipped: true, reason: "already_restored" });
      }
      if (order.inventoryDeducted === false) {
        return NextResponse.json({ success: true, skipped: true, reason: "not_deducted" });
      }
    }

    const nowIso = new Date().toISOString();
    const movements: InventoryMovement[] = [];
    const movementType: InventoryMovementType =
      action === "deduct"
        ? "order_confirmed"
        : order.status === "returned" || order.status === "rto_delivered"
        ? "return_restocked"
        : "order_cancelled";

    // Group items by productId so each product document is updated in a single atomic transaction
    const itemsByProduct = new Map<string, Order["items"]>();
    for (const item of order.items || []) {
      if (!item.productId || !item.quantity) continue;
      const list = itemsByProduct.get(item.productId) || [];
      list.push(item);
      itemsByProduct.set(item.productId, list);
    }

    for (const [productId, items] of itemsByProduct.entries()) {
      const prodRef = db.doc(`products/${productId}`);
      await db.runTransaction(async (tx) => {
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists) return;
        const prod = { id: prodSnap.id, ...(prodSnap.data() as Omit<Product, "id">) };
        const variants = Array.isArray(prod.variants)
          ? prod.variants.map((v) => ({ ...v }))
          : [];

        let changed = false;
        for (const item of items) {
          const idx = variants.findIndex(
            (v) =>
              v.id === item.variantId ||
              (item.sku && v.sku === item.sku) ||
              (v.size === item.size &&
                (v.color || "").toLowerCase() === (item.color || "").toLowerCase())
          );
          if (idx === -1) continue;

          const prevQty = Number(variants[idx].inventory || 0);
          const delta = action === "deduct" ? -Math.abs(item.quantity) : Math.abs(item.quantity);
          const nextQty = Math.max(0, prevQty + delta);
          variants[idx].inventory = nextQty;
          changed = true;

          const mvId = `mv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const mv: InventoryMovement = {
            id: mvId,
            productId: prod.id,
            productName: prod.name,
            variantId: variants[idx].id,
            sku: variants[idx].sku || item.sku,
            size: variants[idx].size,
            type: movementType,
            quantityDelta: delta,
            previousAvailable: prevQty,
            newAvailable: nextQty,
            orderId: order.id,
            reason:
              body.reason?.trim() ||
              (action === "deduct"
                ? `Order ${order.orderNumber} placed`
                : `Order ${order.orderNumber} ${order.status}`),
            actorUid: caller.uid,
            createdAt: nowIso,
          };
          movements.push(mv);
          tx.set(db.doc(`inventory_movements/${mvId}`), mv);
        }

        if (changed) {
          tx.set(
            prodRef,
            {
              variants,
              updatedAt: nowIso,
            },
            { merge: true }
          );
        }
      });
    }

    await orderRef.set(
      action === "deduct"
        ? { inventoryDeducted: true, inventoryRestored: false, updatedAt: nowIso }
        : { inventoryRestored: true, updatedAt: nowIso },
      { merge: true }
    );

    return NextResponse.json({
      success: true,
      action,
      orderId,
      movementsCount: movements.length,
    });
  } catch (err) {
    console.error("[orders/inventory-sync] Error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Inventory sync failed." },
      { status: 500 }
    );
  }
}
