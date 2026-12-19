"use client";

import React, { useState } from "react";
import { Monitor, Smartphone } from "lucide-react";
import type { Banner } from "@/types/banner";
import type { Product } from "@/types/ecommerce";
import { SingleBannerSlide } from "@/components/banners/BannerRenderer";

interface BannerPreviewProps {
  banner: Banner;
  products: Product[];
}

export function BannerPreview({ banner, products }: BannerPreviewProps) {
  const [mode, setMode] = useState<"desktop" | "mobile">("desktop");

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Live Preview
        </span>
        <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5">
          <button
            type="button"
            onClick={() => setMode("desktop")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === "desktop"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-600 hover:text-neutral-900"
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setMode("mobile")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              mode === "mobile"
                ? "bg-white text-neutral-900 shadow-xs"
                : "text-neutral-600 hover:text-neutral-900"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-neutral-100 p-3 flex justify-center overflow-hidden">
        {!banner.desktopImage &&
        !(banner.mediaSlides && banner.mediaSlides.some((s) => s.desktopUrl.trim())) ? (
          <div className="w-full h-[260px] flex flex-col items-center justify-center text-center text-neutral-400 text-xs border-2 border-dashed border-neutral-300 rounded-lg bg-white">
            <p className="font-medium text-neutral-600">No banner media yet</p>
            <p className="mt-1">Upload an image or video slide to see the live preview</p>
          </div>
        ) : (
          <div
            className={`overflow-hidden rounded-lg shadow-sm border border-neutral-200 transition-all ${
              mode === "mobile" ? "w-[320px]" : "w-full"
            }`}
          >
            <SingleBannerSlide
              banner={banner}
              products={products}
              previewViewport={mode}
              disableNavigation
            />
          </div>
        )}
      </div>

      <p className="text-[11px] text-neutral-500">
        {banner.mediaSlides && banner.mediaSlides.length > 1
          ? `Slider preview (${banner.mediaSlides.length} slides · ${mode === "desktop" ? "Desktop" : "Mobile"} view)`
          : mode === "desktop"
          ? "Desktop view (recommended 1920 × 650 px · Image or Video)"
          : banner.mobileImage
          ? "Mobile view (using dedicated mobile media · recommended 768 × 900 px)"
          : "Mobile view (no mobile media uploaded — gracefully falling back to desktop media)"}
      </p>
    </div>
  );
}
