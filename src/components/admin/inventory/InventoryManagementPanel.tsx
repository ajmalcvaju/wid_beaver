"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Package,
  AlertTriangle,
  History,
  Plus,
  Minus,
  Search,
  FileUp,
} from "lucide-react";
import { PurchaseBillImportModal } from "./PurchaseBillImportModal";
import type {
  InventoryMovement,
  InventoryMovementType,
  Product,
  ProductVariant,
} from "@/types/ecommerce";
import {
  adminAdjustInventoryClient,
  fetchInventoryMovementsClient,
} from "@/lib/firebase/commerce";
import { saveProduct } from "@/lib/firebase/firestore";
import { formatPrice } from "@/lib/format";

interface InventoryManagementPanelProps {
  products: Product[];
  adminUid: string;
  onProductsUpdated: (next: Product[]) => void;
  onNotify: (msg: string) => void;
}

export function InventoryManagementPanel({
  products,
  adminUid,
  onProductsUpdated,
  onNotify,
}: InventoryManagementPanelProps) {
  const [search, setSearch] = useState("");
  const [colorFilter, setColorFilter] = useState("ALL");
  const [filter, setFilter] = useState<"all" | "low" | "oos">("all");
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [adjustTarget, setAdjustTarget] = useState<{
    product: Product;
    variant: ProductVariant;
  } | null>(null);
  const [delta, setDelta] = useState("10");
  const [moveType, setMoveType] = useState<InventoryMovementType>("restock");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [importBillOpen, setImportBillOpen] = useState(false);

  useEffect(() => {
    fetchInventoryMovementsClient().then(setMovements).catch(() => {});
  }, []);

  const rows = useMemo(() => {
    const out: Array<{ product: Product; variant: ProductVariant; threshold: number }> = [];
    for (const p of products) {
      for (const v of p.variants) {
        out.push({
          product: p,
          variant: v,
          threshold: v.lowStockThreshold ?? 5,
        });
      }
    }
    return out;
  }, [products]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalReserved = 0;
    let lowCount = 0;
    let oosCount = 0;
    let valuation = 0;
    for (const r of rows) {
      const inv = r.variant.inventory || 0;
      totalUnits += inv;
      totalReserved += r.variant.reservedStock || 0;
      valuation += inv * (r.variant.price || r.product.price);
      if (inv === 0) oosCount += 1;
      else if (inv <= r.threshold) lowCount += 1;
    }
    return { totalUnits, totalReserved, lowCount, oosCount, valuation };
  }, [rows]);

  const allColors = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      if (r.variant.color && !map.has(r.variant.color)) {
        map.set(r.variant.color, r.variant.colorHex || "#141414");
      }
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (
        q &&
        !r.product.name.toLowerCase().includes(q) &&
        !r.variant.sku.toLowerCase().includes(q) &&
        !r.variant.size.toLowerCase().includes(q) &&
        !(r.variant.color || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      if (colorFilter !== "ALL" && r.variant.color !== colorFilter) {
        return false;
      }
      if (filter === "oos") return r.variant.inventory === 0;
      if (filter === "low")
        return r.variant.inventory > 0 && r.variant.inventory <= r.threshold;
      return true;
    });
  }, [rows, search, colorFilter, filter]);

  async function handleAdjustSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;
    let qtyDelta = Math.trunc(Number(delta));
    if (moveType === "restock") qtyDelta = Math.abs(qtyDelta);
    if (moveType === "damaged") qtyDelta = -Math.abs(qtyDelta);
    if (!qtyDelta || !reason.trim()) return;
    setSaving(true);
    try {
      const { newAvailable } = await adminAdjustInventoryClient({
        productId: adjustTarget.product.id,
        productName: adjustTarget.product.name,
        variantId: adjustTarget.variant.id,
        sku: adjustTarget.variant.sku,
        size: adjustTarget.variant.size,
        previousAvailable: adjustTarget.variant.inventory,
        quantityDelta: qtyDelta,
        type: moveType,
        reason: reason.trim(),
        actorUid: adminUid,
      });

      const updatedProducts = products.map((p) => {
        if (p.id !== adjustTarget.product.id) return p;
        const updated: Product = {
          ...p,
          variants: p.variants.map((v) =>
            v.id === adjustTarget.variant.id ? { ...v, inventory: newAvailable } : v
          ),
        };
        saveProduct(updated).catch(() => {});
        return updated;
      });
      onProductsUpdated(updatedProducts);

      const freshMovements = await fetchInventoryMovementsClient();
      setMovements(freshMovements);
      setAdjustTarget(null);
      setReason("");
      onNotify(
        `Updated ${adjustTarget.variant.sku} (${adjustTarget.variant.size}) → ${newAvailable} units`
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Available Units", value: stats.totalUnits },
          { label: "Reserved Units", value: stats.totalReserved },
          { label: "Low Stock SKUs", value: stats.lowCount },
          { label: "Out of Stock SKUs", value: stats.oosCount },
          { label: "Inventory Value", value: formatPrice(stats.valuation) },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-neutral-200 bg-white p-4"
          >
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">
              {card.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-neutral-900">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product, SKU, colour, or size..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-neutral-300 rounded-lg"
          />
        </div>
        <select
          value={colorFilter}
          onChange={(e) => setColorFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-neutral-300 rounded-lg bg-white text-neutral-700"
        >
          <option value="ALL">All Colours ({allColors.length})</option>
          {allColors.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          {(
            [
              { id: "all", label: "All Variants" },
              { id: "low", label: `Low Stock (${stats.lowCount})` },
              { id: "oos", label: `Out of Stock (${stats.oosCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border ${
                filter === f.id
                  ? "bg-[#211A16] text-white border-[#211A16]"
                  : "bg-white text-neutral-700 border-neutral-300"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setImportBillOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer shrink-0"
        >
          <FileUp className="w-3.5 h-3.5 text-[#A98B5E]" />
          Import Purchase Bill (PDF / Excel)
        </button>
      </div>

      {/* Variant Inventory Table */}
      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-[10px] uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Product &amp; SKU</th>
                <th className="px-4 py-3">Colour</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Reserved</th>
                <th className="px-4 py-3 text-right">Committed</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filtered.map(({ product, variant, threshold }) => {
                const isOos = variant.inventory === 0;
                const isLow = !isOos && variant.inventory <= threshold;
                return (
                  <tr key={variant.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-neutral-900">{product.name}</p>
                      <p className="text-[11px] font-mono text-neutral-500">
                        {variant.sku}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 text-neutral-800 font-medium">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-neutral-300 shrink-0"
                          style={{ backgroundColor: variant.colorHex || "#141414" }}
                        />
                        {variant.color || "Standard"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{variant.size}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {variant.inventory}
                    </td>
                    <td className="px-4 py-3 text-right text-amber-700">
                      {variant.reservedStock ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right text-neutral-600">
                      {variant.committedStock ?? 0}
                    </td>
                    <td className="px-4 py-3">
                      {isOos ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-semibold">
                          <AlertTriangle className="w-3 h-3" /> Out of Stock
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                          Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          In Stock
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setAdjustTarget({ product, variant });
                          setDelta("10");
                          setMoveType("restock");
                          setReason("");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-neutral-300 hover:bg-neutral-100 cursor-pointer"
                      >
                        <Package className="w-3.5 h-3.5" /> Adjust
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Stock Movement Ledger */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-800 flex items-center gap-2">
          <History className="w-4 h-4 text-[#A98B5E]" />
          Recent Stock Movements ({movements.length})
        </h3>
        {movements.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4 text-center">
            No stock adjustments recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b text-[10px] uppercase text-neutral-500">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">SKU / Size</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4 text-right">Delta</th>
                  <th className="py-2 pr-4">Reason</th>
                  <th className="py-2">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {movements.slice(0, 20).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-neutral-500">
                      {new Date(m.createdAt).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 pr-4 font-mono">
                      {m.sku} ({m.size})
                    </td>
                    <td className="py-2.5 pr-4 uppercase text-[10px] font-semibold">
                      {m.type.replace(/_/g, " ")}
                    </td>
                    <td
                      className={`py-2.5 pr-4 text-right font-semibold ${
                        m.quantityDelta > 0 ? "text-emerald-700" : "text-red-700"
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="py-2.5 pr-4 text-neutral-700">{m.reason}</td>
                    <td className="py-2.5 text-neutral-500">{m.actorUid}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Import Purchase Bill (PDF / Excel) Modal */}
      {importBillOpen && (
        <PurchaseBillImportModal
          products={products}
          adminUid={adminUid}
          onClose={() => setImportBillOpen(false)}
          onApplied={async (updatedProducts, summaryMsg) => {
            onProductsUpdated(updatedProducts);
            const freshMovements = await fetchInventoryMovementsClient();
            setMovements(freshMovements);
            onNotify(summaryMsg);
          }}
        />
      )}

      {/* Adjust Stock Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setAdjustTarget(null)}
          />
          <form
            onSubmit={handleAdjustSubmit}
            className="relative w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-semibold text-base text-neutral-900">
              Adjust Stock — {adjustTarget.product.name} ({adjustTarget.variant.color} /{" "}
              {adjustTarget.variant.size})
            </h3>
            <p className="text-xs text-neutral-500 flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-full border border-neutral-300 inline-block"
                style={{ backgroundColor: adjustTarget.variant.colorHex || "#141414" }}
              />
              SKU: {adjustTarget.variant.sku} · Current Available:{" "}
              <strong>{adjustTarget.variant.inventory}</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-600 mb-1">
                  Movement Type
                </label>
                <select
                  value={moveType}
                  onChange={(e) => {
                    const nextType = e.target.value as InventoryMovementType;
                    setMoveType(nextType);
                    const cur = Math.trunc(Number(delta || 0)) || 1;
                    if (nextType === "restock") {
                      setDelta(String(Math.abs(cur)));
                    } else if (nextType === "damaged") {
                      setDelta(String(-Math.abs(cur)));
                    }
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                >
                  <option value="restock">New Stock / Restock (+)</option>
                  <option value="manual_adjustment">Manual Adjustment (+ / -)</option>
                  <option value="damaged">Damaged / Write-off (-)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-600 mb-1">
                  {moveType === "restock"
                    ? "Quantity to Add"
                    : moveType === "damaged"
                    ? "Quantity to Remove"
                    : "Quantity Change (+ or -)"}
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const cur = Math.trunc(Number(delta || 0));
                      if (moveType === "restock") {
                        setDelta(String(Math.max(1, cur - 1)));
                      } else if (moveType === "damaged") {
                        setDelta(String(Math.max(-adjustTarget.variant.inventory, cur - 1)));
                      } else {
                        setDelta(String(Math.max(-adjustTarget.variant.inventory, cur - 1)));
                      }
                    }}
                    className="p-2 border border-neutral-300 rounded-lg hover:bg-neutral-100 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    required
                    min={
                      moveType === "restock"
                        ? 1
                        : -adjustTarget.variant.inventory
                    }
                    max={moveType === "damaged" ? -1 : undefined}
                    value={delta}
                    onChange={(e) => setDelta(e.target.value)}
                    className="w-full px-2 py-2 border border-neutral-300 rounded-lg text-xs text-center font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const cur = Math.trunc(Number(delta || 0));
                      if (moveType === "damaged") {
                        setDelta(String(Math.min(-1, cur + 1)));
                      } else {
                        setDelta(String(cur + 1));
                      }
                    }}
                    className="p-2 border border-neutral-300 rounded-lg hover:bg-neutral-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Live Stock Calculation Preview */}
            {(() => {
              const rawDelta = Math.trunc(Number(delta || 0));
              const effectiveDelta =
                moveType === "restock"
                  ? Math.abs(rawDelta)
                  : moveType === "damaged"
                  ? -Math.abs(rawDelta)
                  : rawDelta;
              const projected = Math.max(
                0,
                adjustTarget.variant.inventory + effectiveDelta
              );
              return (
                <div className="rounded-lg bg-neutral-50 border border-neutral-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-neutral-600">
                    Current: <strong className="text-neutral-900">{adjustTarget.variant.inventory}</strong>
                    {" "}
                    <span
                      className={`font-semibold ${
                        effectiveDelta > 0
                          ? "text-emerald-700"
                          : effectiveDelta < 0
                          ? "text-red-600"
                          : "text-neutral-500"
                      }`}
                    >
                      ({effectiveDelta > 0 ? `+${effectiveDelta}` : effectiveDelta})
                    </span>
                  </span>
                  <span className="text-neutral-800">
                    New Stock:{" "}
                    <strong className="text-sm text-[#211A16]">{projected}</strong>
                  </span>
                </div>
              );
            })()}
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Audit Reason *
              </label>
              <input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Received batch #WB-04 from factory"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 text-xs border rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs bg-[#211A16] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving..." : "Record Stock Movement"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
