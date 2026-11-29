"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { BannerDisplayPosition, BannerPageType } from "@/types/banner";
import { useStore } from "@/context/StoreContext";
import { getEligibleBannersForPage } from "@/lib/banners/utils";
import { BannerCollectionRenderer } from "./BannerRenderer";

interface PageBannerSlotProps {
  pageType: BannerPageType;
  productId?: string;
  position?: BannerDisplayPosition;
}

export function PageBannerSlot({
  pageType,
  productId,
  position,
}: PageBannerSlotProps) {
  const { banners, products } = useStore();
  const [tick, setTick] = useState(() => Date.now());

  // Re-evaluate start/expiry schedules automatically every 30 seconds
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const eligible = useMemo(() => {
    const list = getEligibleBannersForPage(
      banners,
      pageType,
      productId,
      new Date(tick)
    );
    if (!position) return list;
    return list.filter((b) => (b.displayPosition || "top") === position);
  }, [banners, pageType, productId, position, tick]);

  if (eligible.length === 0) return null;

  return <BannerCollectionRenderer banners={eligible} products={products} />;
}
