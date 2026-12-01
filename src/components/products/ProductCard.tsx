"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import type { Product } from "@/types/ecommerce";
import { useStore } from "@/context/StoreContext";
import { SEED_PRODUCTS } from "@/data/seed";
import { formatPrice } from "@/lib/format";

const STATIC_SLUGS = new Set(SEED_PRODUCTS.map((p) => p.slug));

interface ProductCardProps {
  product: Product;
  priority?: boolean;
}

/**
 * Exact 1:1 recreation of the AYAAN Best Sellers product card:
 * Warm sand-beige (#E2D9CE) rounded container, inner 4:5 rounded photo,
 * dark espresso QUICK ADD hover bar at the bottom of the image,
 * centered serif title, uppercase micro-subtitle, and price.
 */
export const ProductCard = React.memo(function ProductCard({
  product,
  priority = false,
}: ProductCardProps) {
  const { addToCart } = useStore();
  const productHref = STATIC_SLUGS.has(product.slug)
    ? `/products/${product.slug}`
    : `/product?slug=${encodeURIComponent(product.slug)}`;

  return (
    <article className="group rounded-[10px] bg-[#E2D9CE] border border-[#D8CFC4] p-3 pb-5 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_12px_28px_rgba(33,26,22,0.10)] flex flex-col">
      <div className="relative aspect-[4/5] w-full rounded-[6px] overflow-hidden bg-[#D5CBBF]">
        <Link
          href={productHref}
          className="block relative w-full h-full"
        >
          <Image
            src={product.images[0]}
            alt={`${product.name} — ${product.subtitle}`}
            fill
            priority={priority}
            quality={80}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 20vw"
            className="object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </Link>

        {/* Exact Dark Espresso QUICK ADD bar on hover */}
        <button
          type="button"
          onClick={() => addToCart(product, "L", 1)}
          className="absolute inset-x-0 bottom-0 bg-[#211A16]/95 text-[#F8F5F0] text-[10.5px] tracking-[0.16em] uppercase py-2.5 text-center font-medium opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus:opacity-100 focus:translate-y-0 transition-all duration-200 cursor-pointer hover:bg-[#342A24]"
        >
          QUICK ADD
        </button>
      </div>

      <Link
        href={productHref}
        className="mt-4 text-center block"
      >
        <h3 className="font-serif text-[15px] tracking-[0.06em] uppercase text-[#211A16] group-hover:text-[#6B5F56] transition-colors">
          {product.name}
        </h3>
        <p className="mt-1 text-[9.5px] tracking-[0.12em] uppercase text-[#6B5F56]">
          {product.subtitle}
        </p>
        <p className="mt-2 font-serif text-[13.5px] text-[#211A16] font-medium">
          {formatPrice(product.price)}
        </p>
      </Link>
    </article>
  );
});
