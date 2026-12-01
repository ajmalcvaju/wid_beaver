"use client";

import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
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
const PAGE_SIZE = 10;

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

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section className="w-full bg-[#F8F5F0] py-12 lg:py-16">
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
            Showing {paginated.length} of {filtered.length} products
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
              onChange={(e) =>
                setSortBy(e.target.value as typeof sortBy)
              }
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

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="mt-12 flex items-center justify-center gap-2">
            {Array.from({ length: totalPages }).map((_, idx) => {
              const p = idx + 1;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`w-9 h-9 text-[12px] border cursor-pointer ${
                    page === p
                      ? "bg-[#211A16] text-[#F8F5F0] border-[#211A16]"
                      : "bg-[#FFFFFF] text-[#211A16] border-[#D8CFC4] hover:border-[#211A16]"
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
