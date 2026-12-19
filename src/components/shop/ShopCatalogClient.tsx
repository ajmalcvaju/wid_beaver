"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import type { Product, TeeSize } from "@/types/ecommerce";
import { ProductCard } from "@/components/products/ProductCard";
import { useStore } from "@/context/StoreContext";
import { DEFAULT_PRODUCT_CATEGORIES } from "@/data/seed";

interface ShopCatalogClientProps {
  products: Product[];
  initialCategory?: string;
  title?: string;
  description?: string;
}

const SIZES: TeeSize[] = ["S", "M", "L", "XL", "XXL"];
const PAGE_SIZE_OPTIONS = [5, 10, 15, 20] as const;

function getPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

export function ShopCatalogClient({
  products: initialProducts,
  initialCategory = "all",
  title = "ALL T-SHIRTS",
  description = "Heavyweight 240–260 GSM combed cotton tees crafted with WildBeaver's untamed monochrome spirit.",
}: ShopCatalogClientProps) {
  const { products: liveProducts, settings } = useStore();
  const products = liveProducts.length > 0 ? liveProducts : initialProducts;
  const categoryOptions = useMemo(() => {
    const list =
      settings.productCategories && settings.productCategories.length > 0
        ? settings.productCategories
        : DEFAULT_PRODUCT_CATEGORIES;
    return [
      { id: "all", label: "All" },
      ...list.map((c) => ({ id: c.slug, label: c.name })),
    ];
  }, [settings.productCategories]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [selectedSize, setSelectedSize] = useState<TeeSize | "ALL">("ALL");
  const [sortBy, setSortBy] = useState<"featured" | "price-asc" | "price-desc" | "rating">("featured");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const catalogTopRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    let list = [...products];

    if (category !== "all") {
      list = list.filter(
        (p) => p.category === category || p.collections.includes(category)
      );
    }

    if (selectedSize !== "ALL") {
      list = list.filter((p) =>
        p.variants.some((v) => v.size === selectedSize && v.inventory > 0)
      );
    }

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.subtitle.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }

    if (sortBy === "price-asc") list.sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") list.sort((a, b) => b.price - a.price);
    if (sortBy === "rating") list.sort((a, b) => b.rating - a.rating);

    return list;
  }, [products, category, selectedSize, search, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, filtered.length);
  const paginated = filtered.slice(startIdx, endIdx);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  function goToPage(nextPage: number) {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    setPage(clamped);
    catalogTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section ref={catalogTopRef} className="w-full bg-[#F8F5F0] py-12 lg:py-16 scroll-mt-20">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Heading */}
        <div className="pb-6 border-b border-[#E5DDD3] flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-[10px] tracking-[0.16em] uppercase text-[#6B5F56]">
              WILDBEAVER COLLECTION
            </p>
            <h1 className="mt-2 font-serif text-[32px] sm:text-[40px] tracking-[0.04em] uppercase text-[#211A16] leading-none">
              {title}
            </h1>
            <p className="mt-3 text-[13px] text-[#6B5F56] max-w-[560px]">
              {description}
            </p>
          </div>
          <p className="text-[11px] tracking-[0.12em] uppercase text-[#6B5F56]">
            {filtered.length === 0
              ? "Showing 0 products"
              : `Showing ${startIdx + 1}–${endIdx} of ${filtered.length} products`}
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="mt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E5DDD3]">
          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {categoryOptions.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setPage(1);
                }}
                className={`px-4 py-2 text-[10.5px] tracking-[0.13em] uppercase transition-colors cursor-pointer ${
                  category === cat.id
                    ? "bg-[#211A16] text-[#F8F5F0]"
                    : "bg-[#EAE3DA] text-[#211A16] hover:bg-[#E2D9CE]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Search + Size + Sort */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#6B5F56] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search tees..."
                className="pl-8 pr-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12px] text-[#211A16] placeholder-[#8A8077] focus:outline-none focus:border-[#211A16] w-[180px] sm:w-[210px]"
              />
            </div>

            <select
              aria-label="Filter by size"
              value={selectedSize}
              onChange={(e) => {
                setSelectedSize(e.target.value as TeeSize | "ALL");
                setPage(1);
              }}
              className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[11px] uppercase tracking-[0.1em] text-[#211A16] focus:outline-none focus:border-[#211A16]"
            >
              <option value="ALL">All Sizes</option>
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  Size {s}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as typeof sortBy);
                setPage(1);
              }}
              className="px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[11px] uppercase tracking-[0.1em] text-[#211A16] focus:outline-none focus:border-[#211A16]"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        {/* Product Grid */}
        {paginated.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-serif text-[22px] text-[#211A16]">
              No matching T-shirts found
            </p>
            <p className="mt-2 text-[13px] text-[#6B5F56]">
              Try clearing your filters or searching a different keyword.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory("all");
                setSelectedSize("ALL");
                setSearch("");
              }}
              className="mt-6 bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.15em] uppercase px-7 py-3 cursor-pointer"
            >
              RESET FILTERS
            </button>
          </div>
        ) : (
          <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
            {paginated.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        {/* Pagination Bar */}
        {filtered.length > 0 && (
          <div className="mt-12 pt-6 border-t border-[#E5DDD3] flex flex-col sm:flex-row items-center justify-between gap-4">
            {/* Left: Range + Per-Page Selector */}
            <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[#6B5F56]">
              <span>
                Showing{" "}
                <strong className="text-[#211A16]">
                  {startIdx + 1}–{endIdx}
                </strong>{" "}
                of <strong className="text-[#211A16]">{filtered.length}</strong>{" "}
                products
              </span>
              <span className="text-[#D8CFC4]">|</span>
              <label className="inline-flex items-center gap-2">
                <span className="uppercase tracking-[0.1em] text-[10.5px]">
                  Per page
                </span>
                <select
                  aria-label="Products per page"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#D8CFC4] text-[11.5px] font-medium text-[#211A16] focus:outline-none focus:border-[#211A16] cursor-pointer"
                >
                  {PAGE_SIZE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Right: Prev / Page Numbers / Next */}
            <nav
              aria-label="Shop pagination"
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => goToPage(safePage - 1)}
                className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-[#D8CFC4] bg-[#FFFFFF] text-[11px] uppercase tracking-[0.1em] font-medium text-[#211A16] hover:border-[#211A16] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>

              {getPageNumbers(safePage, totalPages).map((item, idx) =>
                item === "ellipsis" ? (
                  <span
                    key={`el-${idx}`}
                    className="w-8 text-center text-[12px] text-[#8A8077] select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => goToPage(item)}
                    aria-current={safePage === item ? "page" : undefined}
                    className={`min-w-[36px] h-9 px-2 rounded-lg text-[12px] font-medium border transition-all cursor-pointer ${
                      safePage === item
                        ? "bg-[#211A16] text-[#F8F5F0] border-[#211A16] shadow-xs"
                        : "bg-[#FFFFFF] text-[#211A16] border-[#D8CFC4] hover:border-[#211A16]"
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => goToPage(safePage + 1)}
                className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-[#D8CFC4] bg-[#FFFFFF] text-[11px] uppercase tracking-[0.1em] font-medium text-[#211A16] hover:border-[#211A16] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </nav>
          </div>
        )}
      </div>
    </section>
  );
}
