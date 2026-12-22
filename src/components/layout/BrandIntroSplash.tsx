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

    const exitDelay = prefersReduced ? 550 : 2150;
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
      className={`wb-intro-splash fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#000000] text-[#FFFFFF] transition-transform duration-[750ms] ease-[cubic-bezier(0.77,0,0.175,1)] ${
        phase === "exit" ? "-translate-y-full pointer-events-none" : "translate-y-0"
      }`}
    >
      {/* Center Stage — Pure Black Background with Animated Primary Logo */}
      <div
        className={`relative z-10 flex flex-col items-center px-6 text-center transition-all duration-500 ${
          phase === "exit" ? "opacity-0 -translate-y-6 scale-95" : "opacity-100"
        }`}
      >
        <div className="relative flex items-center justify-center wb-anim-emblem">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/wildbeaver-logo-primary-light.png"
              alt="WILDBEAVER — Built Wild Live Free"
              width={540}
              height={323}
              className="relative z-10 h-[165px] sm:h-[215px] md:h-[245px] w-auto object-contain select-none"
            />
            {/* Masked metallic light sweep strictly inside the logo silhouette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 wb-logo-gold-sweep"
              style={{
                WebkitMaskImage: "url('/images/wildbeaver-logo-primary-light.png')",
                maskImage: "url('/images/wildbeaver-logo-primary-light.png')",
                WebkitMaskSize: "contain",
                maskSize: "contain",
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskPosition: "center",
                maskPosition: "center",
              }}
            />
          </div>
        </div>
      </div>

      {/* Skip Button */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-7 right-7 sm:bottom-10 sm:right-10 z-20 text-[10px] tracking-[0.24em] uppercase text-white/45 hover:text-white transition-colors cursor-pointer"
      >
        Skip Intro →
      </button>
    </div>
  );
}
