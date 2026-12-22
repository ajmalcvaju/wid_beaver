"use client";

import React, { useState } from "react";
import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { WildBeaverMark } from "@/components/brand/WildBeaverMark";
import { subscribeNewsletter } from "@/lib/firebase/firestore";

export function Footer() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done">("idle");

  async function handleNewsletter(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("submitting");
    try {
      await subscribeNewsletter(email.trim());
      setEmail("");
      setStatus("done");
    } catch {
      setStatus("idle");
    }
  }

  return (
    <footer className="w-full bg-[#211A16] text-[#F8F5F0] pt-16 pb-8">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Column 1: Brand Info & Inline Navigation */}
          <div className="lg:col-span-3 space-y-4">
            <Link href="/" className="inline-block">
              <WildBeaverMark variant="light" layout="stacked" showTrademark />
            </Link>
            <p className="text-[12.5px] leading-[1.7] text-[#B5ACA3] max-w-[270px]">
              {SITE_CONFIG.footer.blurb}
            </p>
            <div>
              <a
                href={`mailto:${SITE_CONFIG.email}`}
                className="text-[12.5px] text-[#C4A46E] hover:text-[#DFC28F] transition-colors"
              >
                {SITE_CONFIG.email}
              </a>
            </div>
            <div className="pt-4">
              <h3 className="font-serif text-[11px] tracking-[0.14em] uppercase text-[#F8F5F0] font-semibold">
                NAVIGATION
              </h3>
              <ul className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#B5ACA3]">
                {SITE_CONFIG.footer.navInline.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="hover:text-[#F8F5F0] transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Column 2: SHOP */}
          <div className="lg:col-span-2">
            <h3 className="font-serif text-[12px] tracking-[0.12em] uppercase text-[#F8F5F0] font-semibold">
              SHOP
            </h3>
            <ul className="mt-4 space-y-2.5 text-[12.5px] text-[#B5ACA3]">
              {SITE_CONFIG.footer.shopLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="hover:text-[#F8F5F0] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: HELP */}
          <div className="lg:col-span-2">
            <h3 className="font-serif text-[12px] tracking-[0.12em] uppercase text-[#F8F5F0] font-semibold">
              HELP
            </h3>
            <ul className="mt-4 space-y-2.5 text-[12.5px] text-[#B5ACA3]">
              {SITE_CONFIG.footer.helpLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="hover:text-[#F8F5F0] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: ABOUT */}
          <div className="lg:col-span-2">
            <h3 className="font-serif text-[12px] tracking-[0.12em] uppercase text-[#F8F5F0] font-semibold">
              ABOUT
            </h3>
            <ul className="mt-4 space-y-2.5 text-[12.5px] text-[#B5ACA3]">
              {SITE_CONFIG.footer.aboutLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="hover:text-[#F8F5F0] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 5: NEWSLETTER + SPOT US ON */}
          <div className="lg:col-span-3">
            <h3 className="font-serif text-[12px] tracking-[0.12em] uppercase text-[#F8F5F0] font-semibold">
              NEWSLETTER
            </h3>
            <p className="mt-4 text-[12px] leading-[1.65] text-[#B5ACA3]">
              {SITE_CONFIG.footer.newsletterText}
            </p>
            <form
              onSubmit={handleNewsletter}
              autoComplete="off"
              className="mt-5 flex items-center border-b border-[#524841] pb-2"
            >
              <input
                type="email"
                name="newsletter_email"
                autoComplete="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter email address"
                aria-label="Email address"
                className="wb-footer-input w-full bg-transparent text-[12px] text-[#F8F5F0] placeholder-[#8A8077] focus:outline-none pr-2"
              />
              <button
                type="submit"
                disabled={status === "submitting"}
                className="text-[11px] tracking-[0.14em] uppercase text-[#F8F5F0] hover:text-[#C4A46E] transition-colors shrink-0 cursor-pointer font-medium"
              >
                {status === "done" ? "JOINED" : "JOIN"}
              </button>
            </form>

            {/* SPOT US ON: Rounded Grid Box matching Espresso & Gold Theme (temporarily hidden) */}
            <div className="hidden pt-6">
              <h3 className="font-serif text-[11px] tracking-[0.14em] uppercase text-[#F8F5F0] font-semibold">
                SPOT US ON
              </h3>
              <div className="mt-3 grid grid-cols-2 rounded-[10px] border border-[#524841] bg-[#29211C]/70 overflow-hidden">
                <a
                  href={SITE_CONFIG.socials.instagram}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WildBeaver Instagram"
                  className="flex items-center gap-2.5 px-3.5 py-3 border-r border-b border-[#443A33] text-[#F8F5F0] hover:bg-[#322822] hover:text-[#C4A46E] transition-colors"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="text-[#C4A46E] shrink-0"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span className="text-[10px] tracking-[0.11em] uppercase font-medium">
                    INSTAGRAM
                  </span>
                </a>

                <a
                  href={SITE_CONFIG.socials.facebook}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WildBeaver Facebook"
                  className="flex items-center gap-2.5 px-3.5 py-3 border-b border-[#443A33] text-[#F8F5F0] hover:bg-[#322822] hover:text-[#C4A46E] transition-colors"
                >
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="text-[#C4A46E] shrink-0"
                  >
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                  </svg>
                  <span className="text-[10px] tracking-[0.11em] uppercase font-medium">
                    FACEBOOK
                  </span>
                </a>

                <a
                  href={SITE_CONFIG.socials.whatsapp}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WildBeaver WhatsApp"
                  className="col-span-2 flex items-center justify-center gap-2.5 px-3.5 py-3 text-[#F8F5F0] hover:bg-[#322822] hover:text-[#C4A46E] transition-colors"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 448 512"
                    fill="currentColor"
                    aria-hidden="true"
                    className="w-[15px] h-[15px] text-[#C4A46E] shrink-0"
                  >
                    <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
                  </svg>
                  <span className="text-[10px] tracking-[0.11em] uppercase font-medium">
                    WHATSAPP
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Legal Bar */}
        <div className="mt-14 pt-6 border-t border-[#362D27] flex flex-col sm:flex-row items-center justify-between gap-4 text-[10.5px] text-[#8A8077]">
          <div className="space-y-1 text-center sm:text-left">
            <p className="tracking-[0.06em] uppercase">{SITE_CONFIG.footer.copyright}</p>
            <p className="text-[10px] text-[#7A7068]">
              Operated by <span className="text-[#B8ADA2]">BV&amp;J CO.</span> · 1st Floor, Kolakkattil Building, Parambil Bazar, Poloor West, Kozhikode, Kerala 673012 · GSTIN: 32ABHFB8691E1ZE
            </p>
          </div>
          <div className="flex items-center gap-6">
            <Link
              href="/privacy-policy"
              className="hover:text-[#F8F5F0] transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="hover:text-[#F8F5F0] transition-colors"
            >
              Terms &amp; Conditions
            </Link>
            <a
              href="https://instagram.com"
              target="_blank"
              rel="noreferrer"
              aria-label="WildBeaver Instagram"
              className="hover:text-[#F8F5F0] transition-colors"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
