"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { SITE_CONFIG } from "@/config/site";
import { useStore } from "@/context/StoreContext";
import { getOptimizedCloudinaryVideoUrl } from "@/lib/cloudinary/upload";

interface HeroSectionProps {
  mp4Src?: string;
  webmSrc?: string;
  posterSrc?: string;
  headlineLine1?: string;
  headlineLine2?: string;
  subtitle?: string;
}

export function HeroSection(props: HeroSectionProps) {
  const { settings } = useStore();
  const rawMp4Src = props.mp4Src ?? settings.heroVideoMp4 ?? SITE_CONFIG.heroVideo.mp4Src;
  const rawWebmSrc = props.webmSrc ?? settings.heroVideoWebm ?? SITE_CONFIG.heroVideo.webmSrc;
  const mp4Src = getOptimizedCloudinaryVideoUrl(rawMp4Src);
  const webmSrc = getOptimizedCloudinaryVideoUrl(rawWebmSrc);
  const posterSrc = props.posterSrc ?? settings.heroPoster ?? SITE_CONFIG.heroVideo.posterSrc;
  const headlineLine1 =
    props.headlineLine1 ?? settings.heroHeadlineLine1 ?? SITE_CONFIG.heroVideo.headlineLine1;
  const headlineLine2 =
    props.headlineLine2 ?? settings.heroHeadlineLine2 ?? SITE_CONFIG.heroVideo.headlineLine2;
  const subtitle = props.subtitle ?? settings.heroSubtitle ?? SITE_CONFIG.heroVideo.subtitle;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || videoFailed) return;
    el.muted = true;
    const playPromise = el.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Autoplay blocked by browser policy; poster remains visible cleanly
      });
    }
  }, [mp4Src, webmSrc, videoFailed]);

  return (
    <section
      aria-label="Hero"
      className="relative w-full h-[520px] sm:h-[580px] lg:h-[620px] overflow-hidden bg-[#211A16] flex items-center justify-center"
    >
      {/* Poster Fallback Layer (Always rendered for instant LCP & zero CLS) */}
      <Image
        src={posterSrc}
        alt="WildBeaver heavyweight rugged outdoor T-shirts"
        fill
        priority
        quality={82}
        sizes="100vw"
        className="object-cover object-center"
      />

      {/* Configurable Hero Video (public/videos/hero-video.mp4) */}
      {!videoFailed && (
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={posterSrc}
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-[76%_center] md:object-center"
        >
          {webmSrc ? <source src={webmSrc} type="video/webm" /> : null}
          {mp4Src ? <source src={mp4Src} type="video/mp4" /> : null}
        </video>
      )}

      {/* Subtle Warm Editorial Overlay matching reference contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#211A16]/25 via-[#211A16]/35 to-[#211A16]/45"
      />

      {/* Centered Hero Copy & CTAs */}
      <div className="relative z-10 max-w-[820px] mx-auto px-6 text-center text-[#FFFFFF]">
        <h1 className="font-serif font-bold uppercase text-[42px] sm:text-[58px] lg:text-[68px] leading-[1.08] tracking-[0.04em] drop-shadow-[0_2px_14px_rgba(0,0,0,0.28)]">
          {headlineLine1}
          <br />
          {headlineLine2}
        </h1>

        {/* Ornamental Divider with Center Diamond */}
        <div
          aria-hidden="true"
          className="flex items-center justify-center gap-3 my-5"
        >
          <span className="w-20 sm:w-24 h-[1px] bg-white/55" />
          <span className="text-[#DFC28F] text-[12px] leading-none">◇</span>
          <span className="w-20 sm:w-24 h-[1px] bg-white/55" />
        </div>

        <p className="text-[16px] sm:text-[19px] font-normal text-white/95 tracking-[0.01em] drop-shadow-[0_1px_8px_rgba(0,0,0,0.3)]">
          {subtitle}
        </p>

        {/* Sharp Rectangular Dual CTA Buttons */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            href={SITE_CONFIG.heroVideo.primaryCta.href}
            className="inline-flex items-center justify-center bg-[#211A16] text-[#FFFFFF] text-[11px] tracking-[0.16em] uppercase font-medium px-9 py-3.5 min-w-[162px] rounded-none hover:bg-[#342A24] transition-colors"
          >
            {SITE_CONFIG.heroVideo.primaryCta.label}
          </Link>
          <Link
            href={SITE_CONFIG.heroVideo.secondaryCta.href}
            className="inline-flex items-center justify-center bg-[#FFFFFF] text-[#211A16] text-[11px] tracking-[0.16em] uppercase font-medium px-9 py-3.5 min-w-[205px] rounded-none hover:bg-[#F8F5F0] transition-colors"
          >
            {SITE_CONFIG.heroVideo.secondaryCta.label}
          </Link>
        </div>
      </div>
    </section>
  );
}
