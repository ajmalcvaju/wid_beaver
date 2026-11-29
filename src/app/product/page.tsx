"use client";

import React, { Suspense, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/context/StoreContext";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

function DynamicProductInner() {
  const searchParams = useSearchParams();
  const slug = searchParams.get("slug") || "";
  const { products } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === slug),
    [products, slug]
  );

  if (!product) {
    return (
      <section className="w-full bg-[#FFFFFF] py-24 text-center px-6">
        <h1 className="font-serif text-[28px] uppercase text-[#211A16]">
          Product Not Found
        </h1>
        <p className="mt-2 text-[13px] text-[#6B5F56]">
          This T-shirt may have been removed or renamed.
        </p>
        <Link
          href="/shop"
          className="mt-6 inline-block bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5"
        >
          BROWSE ALL TEES
        </Link>
      </section>
    );
  }

  const related = products.filter((p) => p.id !== product.id);
  return (
    <ProductDetailClient
      product={product}
      reviews={[]}
      relatedProducts={related}
    />
  );
}

export default function DynamicProductPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full bg-[#FFFFFF] py-24 text-center text-[13px] text-[#6B5F56]">
          Loading product...
        </div>
      }
    >
      <DynamicProductInner />
    </Suspense>
  );
}
