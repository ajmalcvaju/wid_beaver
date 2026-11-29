"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { SEED_PRODUCTS } from "@/data/seed";
import { formatPrice } from "@/lib/format";

export function SearchModal() {
  const { isSearchOpen, closeSearch, products } = useStore();
  const [query, setQuery] = useState("");
  const seedSlugs = useMemo(() => new Set(SEED_PRODUCTS.map((p) => p.slug)), []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 4);
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [query, products]);

  if (!isSearchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
      <div
        className="absolute inset-0 bg-[#211A16]/55 backdrop-blur-[1px]"
        onClick={closeSearch}
      />
      <div className="relative w-full max-w-[680px] bg-[#F8F5F0] rounded-[10px] border border-[#D8CFC4] shadow-2xl overflow-hidden">
        <div className="flex items-center px-5 py-4 border-b border-[#E5DDD3] gap-3">
          <Search className="w-4 h-4 text-[#6B5F56]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search WildBeaver tees, oversized fits, combo packs..."
            className="w-full bg-transparent text-[14px] text-[#211A16] placeholder-[#8A8077] focus:outline-none"
          />
          <button
            type="button"
            onClick={closeSearch}
            aria-label="Close search"
            className="text-[#6B5F56] hover:text-[#211A16] cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[1.5]" />
          </button>
        </div>

        <div className="p-5 max-h-[60vh] overflow-y-auto">
          <p className="text-[10px] tracking-[0.14em] uppercase text-[#6B5F56] mb-3">
            {query.trim() ? `Results (${results.length})` : "Popular Tees"}
          </p>
          {results.length === 0 ? (
            <p className="text-[13px] text-[#6B5F56] py-6 text-center">
              No tees matched &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {results.map((product) => (
                <Link
                  key={product.id}
                  href={
                    seedSlugs.has(product.slug)
                      ? `/products/${product.slug}`
                      : `/product?slug=${encodeURIComponent(product.slug)}`
                  }
                  onClick={closeSearch}
                  className="flex items-center gap-3 p-2.5 rounded-[8px] bg-[#EAE3DA]/70 hover:bg-[#E2D9CE] transition-colors"
                >
                  <div className="relative w-14 h-16 rounded-[4px] overflow-hidden bg-[#E2D9CE] shrink-0">
                    <Image
                      src={product.images[0]}
                      alt={product.name}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="font-serif text-[13px] tracking-[0.06em] uppercase text-[#211A16] truncate">
                      {product.name}
                    </p>
                    <p className="text-[10px] tracking-[0.1em] uppercase text-[#6B5F56]">
                      {product.subtitle}
                    </p>
                    <p className="text-[12px] font-medium text-[#211A16] mt-0.5">
                      {formatPrice(product.price)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
