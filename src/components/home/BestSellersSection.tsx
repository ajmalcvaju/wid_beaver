"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Product } from "@/types/ecommerce";
import { ProductCard } from "@/components/products/ProductCard";
import { useStore } from "@/context/StoreContext";

interface ProductRowSectionProps {
  id: string;
  title: string;
  viewAllHref: string;
  products: Product[];
  filterFn: (p: Product) => boolean;
  prioritizeImages?: boolean;
  compactTop?: boolean;
}

function ProductRowSection({
  id,
  title,
  viewAllHref,
  products: initialProducts,
  filterFn,
  prioritizeImages = false,
  compactTop = false,
}: ProductRowSectionProps) {
  const { products: liveProducts } = useStore();
  const source = liveProducts.length > 0 ? liveProducts : initialProducts;
  const matched = source.filter(filterFn);
  const topFive = (matched.length > 0 ? matched : source).slice(0, 5);

  if (topFive.length === 0) return null;

  return (
    <section
      aria-labelledby={id}
      className={`w-full bg-[#F8F5F0] ${
        compactTop ? "pt-4 pb-16 lg:pt-6 lg:pb-20" : "py-16 lg:py-20"
      }`}
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Section Header + Hairline Divider */}
        <div className="flex items-end justify-between pb-4 border-b border-[#E5DDD3]">
          <h2
            id={id}
            className="font-serif text-[26px] sm:text-[34px] tracking-[0.04em] uppercase text-[#211A16] font-normal leading-none"
          >
            {title}
          </h2>
          <Link
            href={viewAllHref}
            className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.14em] uppercase text-[#211A16] hover:text-[#A98B5E] transition-colors font-medium"
          >
            VIEW ALL
            <ArrowRight className="w-3.5 h-3.5 stroke-[1.6]" />
          </Link>
        </div>

        {/* 5-Column Product Grid */}
        <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {topFive.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={prioritizeImages && index < 2}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

interface BestSellersSectionProps {
  products: Product[];
}

export function BestSellersSection({ products }: BestSellersSectionProps) {
  return (
    <ProductRowSection
      id="best-sellers-heading"
      title="OUR BEST SELLERS"
      viewAllHref="/collections/best-sellers"
      products={products}
      filterFn={(p) => Boolean(p.bestSeller)}
      prioritizeImages
    />
  );
}

export function NewArrivalsSection({ products }: BestSellersSectionProps) {
  return (
    <ProductRowSection
      id="new-arrivals-heading"
      title="NEW ARRIVALS"
      viewAllHref="/collections/new-arrivals"
      products={products}
      filterFn={(p) => (p.collections || []).includes("new-arrivals")}
      compactTop
    />
  );
}

export function FeaturedProductsSection({ products }: BestSellersSectionProps) {
  return (
    <ProductRowSection
      id="featured-products-heading"
      title="FEATURED PRODUCTS"
      viewAllHref="/shop"
      products={products}
      filterFn={(p) => Boolean(p.featured)}
      compactTop
    />
  );
}
