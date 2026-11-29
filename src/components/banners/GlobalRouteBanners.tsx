"use client";

import React from "react";
import { usePathname } from "next/navigation";
import type { BannerDisplayPosition } from "@/types/banner";
import { resolvePageTypeFromPathname } from "@/lib/banners/utils";
import { PageBannerSlot } from "./PageBannerSlot";

interface GlobalRouteBannersProps {
  position: BannerDisplayPosition;
}

/**
 * Automatically renders eligible dynamic banners for COMBOS, SHOP_ALL, COMPARE,
 * ABOUT_US, FAQ, TRACK_ORDER, and ACCOUNT without modifying existing routes.
 * (HOME and PRODUCT_DETAILS render their own dedicated PageBannerSlot placements.)
 */
export function GlobalRouteBanners({ position }: GlobalRouteBannersProps) {
  const pathname = usePathname();
  const pageType = resolvePageTypeFromPathname(pathname || "/");

  if (!pageType || pageType === "HOME" || pageType === "PRODUCT_DETAILS") {
    return null;
  }

  return <PageBannerSlot pageType={pageType} position={position} />;
}
