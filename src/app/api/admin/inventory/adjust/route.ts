import { NextResponse } from "next/server";
import { getAdminDb, verifyBearerToken } from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const body = (await req.json()) as {
      productId?: string;
      productName?: string;
      variantId?: string;
      sku?: string;
      size?: string;
      previousAvailable?: number;
      quantityDelta?: number;
      type?: string;
      reason?: string;
    };

    const productId = String(body.productId || "").trim();
    const variantId = String(body.variantId || "").trim();
    const quantityDelta = Number(body.quantityDelta);
    const reason = String(body.reason || "").trim();

    if (!productId || !variantId || !Number.isFinite(quantityDelta) || !reason) {
      return NextResponse.json(
        { error: "Product, variant, quantity delta, and audit reason are required." },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const nowIso = new Date().toISOString();
    const prodRef = db.doc(`products/${productId}`);

    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(prodRef);
      if (!snap.exists) {
        throw new Error("Product not found in Firestore.");
      }
      const data = snap.data() as {
        name?: string;
        variants?: Array<{ id: string; sku?: string; size?: string; inventory?: number }>;
      };
      const variants = data.variants || [];
      const target = variants.find((v) => v.id === variantId);
      const previousAvailable =
        target && typeof target.inventory === "number"
          ? target.inventory
          : Number(body.previousAvailable || 0);
      const newAvailable = Math.max(0, previousAvailable + quantityDelta);

      const updatedVariants = variants.map((v) =>
        v.id === variantId ? { ...v, inventory: newAvailable } : v
      );

      tx.update(prodRef, {
        variants: updatedVariants,
        updatedAt: nowIso,
      });

      const movementId = `mv-${Date.now()}`;
      const movement = {
        id: movementId,
        productId,
        productName: String(body.productName || data.name || ""),
        variantId,
        sku: String(body.sku || target?.sku || ""),
        size: String(body.size || target?.size || ""),
        type: String(body.type || "manual_adjustment"),
        quantityDelta,
        previousAvailable,
        newAvailable,
        reason,
        actorUid: caller.uid,
        actorEmail: caller.email || "",
        createdAt: nowIso,
      };

      tx.set(db.doc(`inventory_movements/${movementId}`), movement);

      return { newAvailable, movement };
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("[admin/inventory/adjust] error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to adjust inventory." },
      { status: 500 }
    );
  }
}
