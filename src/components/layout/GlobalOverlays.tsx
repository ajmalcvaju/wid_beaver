"use client";

import dynamic from "next/dynamic";
import { useStore } from "@/context/StoreContext";
import { BrandIntroSplash } from "@/components/layout/BrandIntroSplash";

const CartDrawer = dynamic(
  () => import("@/components/cart/CartDrawer").then((mod) => mod.CartDrawer),
  { ssr: false }
);

const SearchModal = dynamic(
  () => import("@/components/layout/SearchModal").then((mod) => mod.SearchModal),
  { ssr: false }
);

/**
 * Lazy-mounts CartDrawer and SearchModal only when opened,
 * keeping their JS out of the initial critical hydration path.
 */
export function GlobalOverlays() {
  const { isCartOpen, isSearchOpen } = useStore();

  return (
    <>
      <BrandIntroSplash />
      {isCartOpen ? <CartDrawer /> : null}
      {isSearchOpen ? <SearchModal /> : null}
    </>
  );
}
