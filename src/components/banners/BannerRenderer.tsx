"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Banner } from "@/types/banner";
import type { Product } from "@/types/ecommerce";
import { resolveBannerCtaUrl } from "@/lib/banners/utils";
import { getOptimizedCloudinaryImageUrl } from "@/lib/cloudinary/upload";

interface SingleBannerSlideProps {
  banner: Banner;
  products: Product[];
  previewViewport?: "desktop" | "mobile";
  disableNavigation?: boolean;
}

const HEADING_SIZE_CLASSES = {
  sm: "text-[22px] sm:text-[28px] lg:text-[34px]",
  md: "text-[26px] sm:text-[36px] lg:text-[44px]",
  lg: "text-[30px] sm:text-[42px] lg:text-[54px]",
  xl: "text-[34px] sm:text-[50px] lg:text-[64px]",
} as const;

const SUBTITLE_SIZE_CLASSES = {
  sm: "text-[12px] sm:text-[14px]",
  md: "text-[14px] sm:text-[16px]",
  lg: "text-[15px] sm:text-[18px]",
} as const;

const ALIGN_CLASSES = {
  left: "items-start text-left",
  center: "items-center text-center",
  right: "items-end text-right",
} as const;

const POSITION_CLASSES = {
  top: "justify-start pt-8 sm:pt-12",
  center: "justify-center",
  bottom: "justify-end pb-8 sm:pb-12",
} as const;

const BUTTON_STYLE_CLASSES = {
  dark: "bg-[#211A16] text-[#FFFFFF] hover:bg-[#342A24]",
  light: "bg-[#FFFFFF] text-[#211A16] hover:bg-[#F8F5F0]",
  outline:
    "bg-transparent text-[#FFFFFF] border border-white/70 hover:bg-white hover:text-[#211A16]",
  gold: "bg-[#A98B5E] text-[#FFFFFF] hover:bg-[#93764B]",
} as const;

export function SingleBannerSlide({
  banner,
  products,
  previewViewport,
  disableNavigation = false,
}: SingleBannerSlideProps) {
  const hasText = Boolean(
    banner.heading?.trim() ||
      banner.subtitle?.trim() ||
      banner.buttonText?.trim()
  );

  const ctaUrl = resolveBannerCtaUrl(
    banner.destinationType,
    banner.destinationUrl,
    banner.destinationProductId,
    products
  );
  const isExternal =
    ctaUrl.startsWith("http://") || ctaUrl.startsWith("https://");

  const mobileImg = getOptimizedCloudinaryImageUrl(
    banner.mobileImage?.trim() || banner.desktopImage,
    900
  );
  const desktopImg = getOptimizedCloudinaryImageUrl(banner.desktopImage, 1600);

  const heightClass =
    previewViewport === "mobile"
      ? "min-h-[380px] aspect-[4/5]"
      : previewViewport === "desktop"
      ? "min-h-[320px] aspect-[16/5.5]"
      : "min-h-[300px] sm:min-h-[360px] lg:min-h-[420px]";

  const ctaElement = banner.buttonText?.trim() ? (
    disableNavigation ? (
      <span
        className={`mt-5 inline-flex items-center justify-center px-8 py-3 text-[11px] tracking-[0.16em] uppercase font-medium transition-colors rounded-none ${
          BUTTON_STYLE_CLASSES[banner.buttonStyle] || BUTTON_STYLE_CLASSES.dark
        }`}
      >
        {banner.buttonText}
      </span>
    ) : isExternal || banner.buttonTarget === "_blank" ? (
      <a
        href={ctaUrl}
        target={banner.buttonTarget}
        rel={banner.buttonTarget === "_blank" ? "noopener noreferrer" : undefined}
        className={`mt-5 inline-flex items-center justify-center px-8 py-3 text-[11px] tracking-[0.16em] uppercase font-medium transition-colors rounded-none ${
          BUTTON_STYLE_CLASSES[banner.buttonStyle] || BUTTON_STYLE_CLASSES.dark
        }`}
      >
        {banner.buttonText}
      </a>
    ) : (
      <Link
        href={ctaUrl}
        className={`mt-5 inline-flex items-center justify-center px-8 py-3 text-[11px] tracking-[0.16em] uppercase font-medium transition-colors rounded-none ${
          BUTTON_STYLE_CLASSES[banner.buttonStyle] || BUTTON_STYLE_CLASSES.dark
        }`}
      >
        {banner.buttonText}
      </Link>
    )
  ) : null;

  return (
    <div
      className={`relative w-full overflow-hidden bg-[#211A16] ${heightClass} flex flex-col`}
    >
      {/* Responsive Desktop & Mobile Image */}
      {previewViewport === "mobile" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mobileImg}
          alt={banner.altText || banner.bannerName}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : previewViewport === "desktop" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={desktopImg}
          alt={banner.altText || banner.bannerName}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : (
        <picture className="absolute inset-0 w-full h-full">
          {banner.mobileImage && (
            <source media="(max-width: 767px)" srcSet={mobileImg} />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={desktopImg}
            alt={banner.altText || banner.bannerName}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-center"
          />
        </picture>
      )}

      {/* Configurable Darkness Overlay */}
      {banner.overlayOpacity > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#14100D]"
          style={{ opacity: Math.min(85, Math.max(0, banner.overlayOpacity)) / 100 }}
        />
      )}

      {/* Optional Text & CTA Content Layer */}
      {hasText && (
        <div
          className={`relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-6 sm:px-12 py-10 flex flex-col ${
            POSITION_CLASSES[banner.textPosition] || POSITION_CLASSES.center
          } ${ALIGN_CLASSES[banner.textAlignment] || ALIGN_CLASSES.center}`}
          style={{ color: banner.textColor || "#FFFFFF" }}
        >
          <div className="max-w-[680px]">
            {banner.heading?.trim() && (
              <h2
                className={`font-serif font-bold uppercase leading-[1.1] tracking-[0.04em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.28)] ${
                  HEADING_SIZE_CLASSES[banner.headingSize] ||
                  HEADING_SIZE_CLASSES.md
                }`}
              >
                {banner.heading}
              </h2>
            )}
            {banner.subtitle?.trim() && (
              <p
                className={`mt-3 leading-[1.6] opacity-95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.25)] ${
                  SUBTITLE_SIZE_CLASSES[banner.subtitleSize] ||
                  SUBTITLE_SIZE_CLASSES.md
                }`}
              >
                {banner.subtitle}
              </p>
            )}
            {ctaElement}
          </div>
        </div>
      )}
    </div>
  );
}

interface BannerCollectionRendererProps {
  banners: Banner[];
  products: Product[];
}

export function BannerCollectionRenderer({
  banners,
  products,
}: BannerCollectionRendererProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const carouselBanners = banners.filter((b) => b.displayType === "carousel");
  const sectionBanners = banners.filter((b) => b.displayType !== "carousel");

  const safeIndex =
    carouselBanners.length > 0 ? activeIndex % carouselBanners.length : 0;
  const activeCarouselBanner = carouselBanners[safeIndex];
  const autoSlide = activeCarouselBanner?.carouselAutoSlide ?? true;
  const intervalMs = Math.max(
    2500,
    activeCarouselBanner?.carouselIntervalMs || 5000
  );

  useEffect(() => {
    if (carouselBanners.length <= 1 || !autoSlide || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % carouselBanners.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [carouselBanners.length, autoSlide, paused, intervalMs]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || carouselBanners.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (Math.abs(delta) > 40) {
      if (delta < 0) {
        setActiveIndex((prev) => (prev + 1) % carouselBanners.length);
      } else {
        setActiveIndex((prev) =>
          prev === 0 ? carouselBanners.length - 1 : prev - 1
        );
      }
    }
    touchStartX.current = null;
  };

  if (banners.length === 0) return null;

  return (
    <div className="w-full space-y-6">
      {/* Carousel Group */}
      {carouselBanners.length > 0 && (
        <section
          aria-label="Promotional Banners"
          className="relative w-full overflow-hidden group"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <SingleBannerSlide
            banner={carouselBanners[safeIndex]}
            products={products}
          />

          {carouselBanners.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev === 0 ? carouselBanners.length - 1 : prev - 1
                  )
                }
                aria-label="Previous banner"
                className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#211A16]/70 text-[#F8F5F0] flex items-center justify-center hover:bg-[#211A16] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 stroke-[1.6]" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => (prev + 1) % carouselBanners.length)
                }
                aria-label="Next banner"
                className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#211A16]/70 text-[#F8F5F0] flex items-center justify-center hover:bg-[#211A16] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5 stroke-[1.6]" />
              </button>

              {/* Pagination Dots */}
              <div className="absolute bottom-4 inset-x-0 z-20 flex items-center justify-center gap-2">
                {carouselBanners.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Go to banner ${idx + 1}`}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === safeIndex
                        ? "w-7 bg-[#FFFFFF]"
                        : "w-2 bg-[#FFFFFF]/50 hover:bg-[#FFFFFF]/80"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Individual Banner Sections */}
      {sectionBanners.map((banner) => (
        <section
          key={banner.id}
          aria-label={banner.bannerName}
          className="w-full"
        >
          <SingleBannerSlide banner={banner} products={products} />
        </section>
      ))}
    </div>
  );
}
