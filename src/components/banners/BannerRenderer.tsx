"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Banner, BannerMediaSlide } from "@/types/banner";
import type { Product } from "@/types/ecommerce";
import { resolveBannerCtaUrl } from "@/lib/banners/utils";
import { getOptimizedCloudinaryImageUrl } from "@/lib/cloudinary/upload";

function isVideoUrl(url?: string): boolean {
  if (!url) return false;
  return (
    /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url) ||
    url.includes("/video/upload/")
  );
}

function resolveBannerSlides(banner: Banner): BannerMediaSlide[] {
  const validSlides = (banner.mediaSlides || []).filter((s) =>
    Boolean(s.desktopUrl?.trim())
  );
  if (validSlides.length > 0) return validSlides;
  if (!banner.desktopImage?.trim()) return [];
  const inferredType =
    banner.mediaType || (isVideoUrl(banner.desktopImage) ? "video" : "image");
  return [
    {
      id: "default-slide",
      mediaType: inferredType,
      desktopUrl: banner.desktopImage,
      mobileUrl: banner.mobileImage || undefined,
    },
  ];
}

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
  const slides = resolveBannerSlides(banner);
  const [slideIdx, setSlideIdx] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);
  const slideTouchStartX = useRef<number | null>(null);

  const safeSlideIdx = slides.length > 0 ? slideIdx % slides.length : 0;
  const activeSlide = slides[safeSlideIdx];
  const slideIntervalMs = Math.max(2500, banner.carouselIntervalMs || 5000);
  const slideAutoPlay = banner.carouselAutoSlide ?? true;

  useEffect(() => {
    if (slides.length <= 1 || !slideAutoPlay || slidePaused) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, slideIntervalMs);
    return () => clearInterval(timer);
  }, [slides.length, slideAutoPlay, slidePaused, slideIntervalMs]);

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

  const activeDesktopRaw = activeSlide?.desktopUrl || banner.desktopImage;
  const activeMobileRaw = activeSlide?.mobileUrl?.trim() || activeDesktopRaw;
  const activeIsVideo =
    activeSlide?.mediaType === "video" || isVideoUrl(activeDesktopRaw);

  const mobileImg = activeIsVideo
    ? activeMobileRaw
    : getOptimizedCloudinaryImageUrl(activeMobileRaw, 900);
  const desktopImg = activeIsVideo
    ? activeDesktopRaw
    : getOptimizedCloudinaryImageUrl(activeDesktopRaw, 1600);

  const heightClass =
    previewViewport === "mobile"
      ? "h-[420px]"
      : previewViewport === "desktop"
      ? "h-[380px]"
      : "h-[380px] sm:h-[420px] lg:h-[480px]";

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
      className={`relative w-full overflow-hidden bg-[#211A16] ${heightClass} flex flex-col group/slide`}
      onMouseEnter={() => setSlidePaused(true)}
      onMouseLeave={() => setSlidePaused(false)}
      onTouchStart={(e) => {
        slideTouchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (slideTouchStartX.current === null || slides.length <= 1) return;
        const endX = e.changedTouches[0]?.clientX ?? slideTouchStartX.current;
        const delta = endX - slideTouchStartX.current;
        if (Math.abs(delta) > 40) {
          setSlideIdx((prev) =>
            delta < 0
              ? (prev + 1) % slides.length
              : prev === 0
              ? slides.length - 1
              : prev - 1
          );
        }
        slideTouchStartX.current = null;
      }}
    >
      {/* Responsive Desktop & Mobile Image or Video */}
      {activeIsVideo ? (
        previewViewport === "mobile" ? (
          <video
            key={`mob-${mobileImg}`}
            src={mobileImg}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : previewViewport === "desktop" ? (
          <video
            key={`desk-${desktopImg}`}
            src={desktopImg}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <>
            {activeSlide?.mobileUrl?.trim() && (
              <video
                key={`live-mob-${mobileImg}`}
                src={mobileImg}
                autoPlay
                loop
                muted
                playsInline
                className="md:hidden absolute inset-0 w-full h-full object-cover object-center"
              />
            )}
            <video
              key={`live-desk-${desktopImg}`}
              src={desktopImg}
              autoPlay
              loop
              muted
              playsInline
              className={`${
                activeSlide?.mobileUrl?.trim() ? "hidden md:block" : "block"
              } absolute inset-0 w-full h-full object-cover object-center`}
            />
          </>
        )
      ) : previewViewport === "mobile" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mobileImg}
          alt={banner.altText || banner.bannerName}
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
        />
      ) : previewViewport === "desktop" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={desktopImg}
          alt={banner.altText || banner.bannerName}
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
        />
      ) : (
        <picture className="absolute inset-0 w-full h-full">
          {activeSlide?.mobileUrl?.trim() && (
            <source media="(max-width: 767px)" srcSet={mobileImg} />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={desktopImg}
            alt={banner.altText || banner.bannerName}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover object-center transition-opacity duration-500"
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

      {/* Multi-Slide Slider Arrows & Indicator Dots */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() =>
              setSlideIdx((prev) =>
                prev === 0 ? slides.length - 1 : prev - 1
              )
            }
            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center backdrop-blur-[2px] transition-opacity opacity-80 group-hover/slide:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => setSlideIdx((prev) => (prev + 1) % slides.length)}
            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center backdrop-blur-[2px] transition-opacity opacity-80 group-hover/slide:opacity-100 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id || idx}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => setSlideIdx(idx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === safeSlideIdx
                    ? "w-6 bg-white"
                    : "w-1.5 bg-white/50 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        </>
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
