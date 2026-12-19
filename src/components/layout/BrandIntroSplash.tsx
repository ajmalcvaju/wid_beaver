"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const INTRO_SESSION_KEY = "wb_intro_seen_v1";

/**
 * Editorial luxury splash intro shown once per browser session when opening WildBeaver.
 * Skips automatically on /admin routes and supports instant dismiss.
 */
export function BrandIntroSplash() {
  const pathname = usePathname();
  const [phase, setPhase] = useState<"hidden" | "enter" | "exit">("enter");

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname?.startsWith("/admin")) {
      setPhase("hidden");
      return;
    }

    try {
      if (window.sessionStorage.getItem(INTRO_SESSION_KEY)) {
        setPhase("hidden");
        return;
      }
      window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    } catch {
      // ignore storage errors in restricted environments
    }

    const prefersReduced = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    document.body.style.overflow = "hidden";

    const exitDelay = prefersReduced ? 550 : 1950;
    const hideDelay = exitDelay + (prefersReduced ? 280 : 750);

    const tExit = window.setTimeout(() => {
      setPhase("exit");
      document.body.style.overflow = "";
    }, exitDelay);

    const tHide = window.setTimeout(() => {
      document.documentElement.dataset.wbIntro = "skip";
      setPhase("hidden");
    }, hideDelay);

    return () => {
      window.clearTimeout(tExit);
      window.clearTimeout(tHide);
      document.body.style.overflow = "";
    };
  }, [pathname]);

  function handleSkip() {
    setPhase("exit");
    document.body.style.overflow = "";
    window.setTimeout(() => {
      document.documentElement.dataset.wbIntro = "skip";
      setPhase("hidden");
    }, 650);
  }

  if (phase === "hidden") return null;

  return (
    <div
      role="presentation"
      aria-hidden={phase === "exit"}
      className={`wb-intro-splash fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#17120F] text-[#F8F5F0] transition-transform duration-[750ms] ease-[cubic-bezier(0.77,0,0.175,1)] ${
        phase === "exit" ? "-translate-y-full pointer-events-none" : "translate-y-0"
      }`}
    >
      {/* Ambient Radial Bronze Spotlight */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(169,139,94,0.22) 0%, rgba(33,26,22,0.55) 42%, rgba(23,18,15,1) 78%)",
        }}
      />

      {/* Subtle Editorial Framing Lines */}
      <div className="pointer-events-none absolute inset-5 sm:inset-8 border border-[#A98B5E]/20 rounded-2xl wb-anim-frame" />

      {/* Center Stage */}
      <div
        className={`relative z-10 flex flex-col items-center px-6 text-center transition-all duration-500 ${
          phase === "exit" ? "opacity-0 -translate-y-6 scale-95" : "opacity-100"
        }`}
      >
        {/* Top Eyebrow */}
        <div className="flex items-center gap-3 mb-6 wb-anim-fade-up">
          <span className="h-px w-8 sm:w-12 bg-gradient-to-r from-transparent to-[#A98B5E] wb-anim-line-grow" />
          <span className="text-[9.5px] sm:text-[10.5px] font-medium tracking-[0.34em] uppercase text-[#C4A46E]">
            Est. 2026 · Untamed Monochrome
          </span>
          <span className="h-px w-8 sm:w-12 bg-gradient-to-l from-transparent to-[#A98B5E] wb-anim-line-grow" />
        </div>

        {/* WildBeaver Logo with Subtle Shimmer */}
        <div className="relative overflow-hidden px-4 py-2 wb-anim-logo-reveal">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/wildbeaver-logo.png"
            alt="WILDBEAVER"
            width={974}
            height={199}
            className="h-[58px] sm:h-[84px] w-auto object-contain brightness-0 invert drop-shadow-[0_12px_32px_rgba(169,139,94,0.28)]"
          />
          <div className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[#F8F5F0]/25 to-transparent wb-anim-shimmer" />
        </div>

        {/* Tagline */}
        <p className="mt-5 font-serif text-[14px] sm:text-[17px] tracking-[0.16em] uppercase text-[#E9E0D5] wb-anim-fade-up-delay">
          Heavyweight 240–260 GSM Streetwear
        </p>

        {/* Animated Bronze Progress Hairline */}
        <div className="mt-7 w-44 sm:w-56 h-[2px] rounded-full bg-[#F8F5F0]/12 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-[#A98B5E] via-[#E5CFA6] to-[#A98B5E] wb-anim-progress" />
        </div>
      </div>

      {/* Bottom Bronze Curtain Edge */}
      <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#A98B5E]/70 to-transparent" />

      {/* Skip Button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-7 right-7 sm:bottom-10 sm:right-10 z-20 text-[10px] tracking-[0.22em] uppercase text-[#A98B5E]/80 hover:text-[#F8F5F0] transition-colors cursor-pointer"
      >
        Skip Intro →
      </button>
    </div>
  );
}
