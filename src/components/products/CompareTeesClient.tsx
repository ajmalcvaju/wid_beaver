"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Plus, RotateCcw, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatPrice } from "@/lib/format";
import type { Product } from "@/types/ecommerce";

interface CompareTeesClientProps {
  initialProducts: Product[];
}

const MAX_COMPARE = 5;

export function CompareTeesClient({ initialProducts }: CompareTeesClientProps) {
  const { products: liveProducts } = useStore();
  const catalog = liveProducts.length > 0 ? liveProducts : initialProducts;

  const defaultIds = useMemo(
    () => catalog.slice(0, Math.min(4, catalog.length)).map((p) => p.id),
    [catalog]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialProducts.slice(0, Math.min(4, initialProducts.length)).map((p) => p.id)
  );

  const selectedTees = useMemo(() => {
    const map = new Map(catalog.map((p) => [p.id, p]));
    const resolved = selectedIds
      .map((id) => map.get(id))
      .filter((p): p is Product => Boolean(p));
    return resolved.length > 0 ? resolved : catalog.slice(0, Math.min(3, catalog.length));
  }, [catalog, selectedIds]);

  const unselectedTees = useMemo(
    () => catalog.filter((p) => !selectedTees.some((s) => s.id === p.id)),
    [catalog, selectedTees]
  );

  function toggleTee(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, id];
    });
  }

  function swapSlot(slotIndex: number, newId: string) {
    if (!newId) return;
    setSelectedIds((prev) => {
      const next = [...prev];
      const existingIdx = next.indexOf(newId);
      if (existingIdx !== -1 && existingIdx !== slotIndex) {
        next[existingIdx] = next[slotIndex];
      }
      next[slotIndex] = newId;
      return next;
    });
  }

  function removeSlot(id: string) {
    setSelectedIds((prev) =>
      prev.length > 1 ? prev.filter((item) => item !== id) : prev
    );
  }

  return (
    <section className="w-full bg-[#F8F5F0] py-12 lg:py-16">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Header */}
        <div className="pb-6 border-b border-[#E5DDD3] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56]">
              SIDE-BY-SIDE GUIDE
            </p>
            <h1 className="mt-2 font-serif text-[32px] sm:text-[40px] uppercase tracking-[0.04em] text-[#211A16]">
              COMPARE OUR TEES
            </h1>
            <p className="mt-2 text-[13px] text-[#6B5F56]">
              Pick up to {MAX_COMPARE} T-shirts below to compare fabric weight, fit, colourways, sizes, and pricing side by side.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedIds(defaultIds)}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3.5 py-2 rounded-lg border border-[#D8CFC4] bg-[#FFFFFF] text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#211A16] hover:border-[#211A16] cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#A98B5E]" />
            Reset Selection
          </button>
        </div>

        {/* Interactive T-Shirt Picker */}
        <div className="mt-6 rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] p-5 shadow-[0_4px_18px_rgba(33,26,22,0.03)] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#5C5148]">
              Choose T-Shirts to Compare ({selectedTees.length} / {MAX_COMPARE} selected)
            </p>
            {selectedTees.length < MAX_COMPARE && unselectedTees.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Add a T-shirt to compare"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      toggleTee(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#DFD6CB] text-[11.5px] text-[#211A16] focus:border-[#211A16] focus:outline-none cursor-pointer"
                >
                  <option value="">+ Quick Add T-Shirt...</option>
                  {unselectedTees.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatPrice(p.price)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {catalog.map((p) => {
              const isSelected = selectedTees.some((s) => s.id === p.id);
              const atLimit = !isSelected && selectedTees.length >= MAX_COMPARE;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={atLimit}
                  onClick={() => toggleTee(p.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-medium tracking-[0.06em] uppercase border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isSelected
                      ? "bg-[#211A16] text-[#F8F5F0] border-[#211A16] shadow-xs"
                      : "bg-[#FAF8F5] text-[#211A16] border-[#DFD6CB] hover:border-[#211A16]"
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                    style={{ backgroundColor: p.colors[0]?.hex || "#211A16" }}
                  />
                  <span>{p.name}</span>
                  {isSelected ? (
                    <Check className="w-3 h-3 text-[#A98B5E]" />
                  ) : (
                    <Plus className="w-3 h-3 text-[#8E8278]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Comparison Table */}
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#D8CFC4]">
                <th className="py-4 pr-4 text-[11px] uppercase tracking-[0.14em] text-[#6B5F56] w-[170px] align-bottom">
                  Specification
                </th>
                {selectedTees.map((p, idx) => (
                  <th key={p.id} className="py-4 px-3 text-center align-top">
                    {/* Column Swap + Remove Controls */}
                    <div className="flex items-center justify-center gap-1.5 mb-3 max-w-[175px] mx-auto">
                      <select
                        aria-label={`Change T-shirt in slot ${idx + 1}`}
                        value={p.id}
                        onChange={(e) => swapSlot(idx, e.target.value)}
                        className="flex-1 min-w-0 px-2 py-1 rounded-md bg-[#FFFFFF] border border-[#D8CFC4] text-[11px] font-medium text-[#211A16] focus:border-[#211A16] focus:outline-none cursor-pointer"
                      >
                        {catalog.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.name}
                          </option>
                        ))}
                      </select>
                      {selectedTees.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSlot(p.id)}
                          aria-label={`Remove ${p.name} from comparison`}
                          className="p-1 rounded-md border border-[#E5DDD2] bg-[#FFFFFF] text-[#6B5F56] hover:text-red-600 hover:border-red-300 transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <Link href={`/products/${p.slug}`} className="block group">
                      <div className="relative aspect-[4/5] w-32 mx-auto rounded-[8px] overflow-hidden bg-[#E2D9CE] border border-[#D8CFC4]">
                        <Image
                          src={p.images[0] || "/images/products/untamed-black.jpg"}
                          alt={p.name}
                          fill
                          sizes="128px"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <p className="mt-3 font-serif text-[15px] uppercase tracking-[0.06em] text-[#211A16] group-hover:text-[#A98B5E] transition-colors">
                        {p.name}
                      </p>
                      <p className="text-[12.5px] text-[#6B5F56] font-normal mt-0.5">
                        {formatPrice(p.price)}
                      </p>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-[12.5px] text-[#211A16]">
              <tr className="border-b border-[#E5DDD3]">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Weight / Type
                </td>
                {selectedTees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.subtitle}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3] bg-[#EAE3DA]/40">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Fabric
                </td>
                {selectedTees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.fabric}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3]">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Silhouette / Fit
                </td>
                {selectedTees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.fit}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3] bg-[#EAE3DA]/40">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Colourways
                </td>
                {selectedTees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    <div className="inline-flex flex-wrap items-center justify-center gap-2">
                      {p.colors.map((c) => (
                        <span
                          key={c.name}
                          className="inline-flex items-center gap-1.5 text-[12px]"
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-[#C8BFB4]"
                            style={{ backgroundColor: c.hex }}
                          />
                          {c.name}
                        </span>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3]">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Sizes
                </td>
                {selectedTees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center text-[11.5px] tracking-wider">
                    {(p.sizes || []).join(" · ")}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-5 pr-4" />
                {selectedTees.map((p) => (
                  <td key={p.id} className="py-5 px-3 text-center">
                    <Link
                      href={`/products/${p.slug}`}
                      className="inline-block rounded-lg bg-[#211A16] text-[#F8F5F0] text-[10px] tracking-[0.14em] uppercase px-5 py-2.5 hover:bg-[#342A24] transition-colors"
                    >
                      VIEW TEE
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
