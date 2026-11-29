"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Product } from "@/types/ecommerce";
import { ProductCard } from "@/components/products/ProductCard";
import { useStore } from "@/context/StoreContext";

interface BestSellersSectionProps {
  products: Product[];
}

export function BestSellersSection({ products: initialProducts }: BestSellersSectionProps) {
  const { products: liveProducts } = useStore();
  const source = liveProducts.length > 0 ? liveProducts : initialProducts;
  const bestSellers = source.filter((p) => p.bestSeller);
  const topFive = (bestSellers.length > 0 ? bestSellers : source).slice(0, 5);

  return (
    <section
      aria-labelledby="best-sellers-heading"
      className="w-full bg-[#F8F5F0] py-16 lg:py-20"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Section Header + Hairline Divider */}
        <div className="flex items-end justify-between pb-4 border-b border-[#E5DDD3]">
          <h2
            id="best-sellers-heading"
            className="font-serif text-[26px] sm:text-[34px] tracking-[0.04em] uppercase text-[#211A16] font-normal leading-none"
          >
            OUR BEST SELLERS
          </h2>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.14em] uppercase text-[#211A16] hover:text-[#A98B5E] transition-colors font-medium"
          >
            VIEW ALL
            <ArrowRight className="w-3.5 h-3.5 stroke-[1.6]" />
          </Link>
        </div>

        {/* 5-Column Product Grid matching Screenshot 3 */}
        <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-5">
          {topFive.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={index < 2}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
