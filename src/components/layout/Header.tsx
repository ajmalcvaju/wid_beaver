"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, User, ShoppingBag, Menu, X } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { useStore } from "@/context/StoreContext";

export function Header() {
  const { cartCount, openCart, openSearch } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#000000] border-b border-white/10">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 h-[78px] grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* Left Navigation */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-1.5 -ml-1.5 text-white hover:opacity-70 transition-opacity"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5 stroke-[1.5]" />
          </button>

          <nav
            aria-label="Primary Left"
            className="hidden lg:flex items-center gap-7"
          >
            {SITE_CONFIG.navLeft.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-[11px] tracking-[0.13em] uppercase text-white/90 hover:text-[#DFC28F] transition-colors font-medium"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Center Brand Logo */}
        <div className="justify-self-center">
          <Link
            href="/"
            aria-label="WildBeaver Home"
            className="inline-flex items-center justify-center py-1 transition-opacity hover:opacity-90"
          >
            <Image
              src="/images/wildbeaver-logo-primary-light.png"
              alt="WILDBEAVER — Built Wild Live Free"
              width={540}
              height={323}
              priority
              className="h-[54px] sm:h-[60px] w-auto object-contain"
            />
          </Link>
        </div>

        {/* Right Navigation + Utility Icons */}
        <div className="justify-self-end flex items-center gap-5 lg:gap-7">
          <nav
            aria-label="Primary Right"
            className="hidden lg:flex items-center gap-7"
          >
            {SITE_CONFIG.navRight.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-[11px] tracking-[0.13em] uppercase text-white/90 hover:text-[#DFC28F] transition-colors font-medium"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3 sm:gap-5 text-white/90">
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search products"
              className="hover:text-[#DFC28F] transition-colors cursor-pointer"
            >
              <Search className="w-[17px] h-[17px] stroke-[1.5]" />
            </button>

            <Link
              href="/account"
              aria-label="Customer Account"
              className="hover:text-[#DFC28F] transition-colors"
            >
              <User className="w-[17px] h-[17px] stroke-[1.5]" />
            </Link>

            <button
              type="button"
              onClick={openCart}
              aria-label="Shopping Bag"
              className="relative hover:text-[#DFC28F] transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-[17px] h-[17px] stroke-[1.5]" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#F8F5F0] text-[#000000] text-[9px] font-semibold flex items-center justify-center leading-none">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[300px] max-w-[85vw] h-full bg-[#0A0908] text-white shadow-2xl flex flex-col p-6 border-r border-white/10">
            <div className="flex items-center justify-between pb-5 border-b border-white/10">
              <Image
                src="/images/wildbeaver-logo-primary-light.png"
                alt="WILDBEAVER — Built Wild Live Free"
                width={540}
                height={323}
                className="h-[44px] w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>
            <nav className="flex flex-col gap-5 py-6">
              {[...SITE_CONFIG.navLeft, ...SITE_CONFIG.navRight, { label: "TRACK ORDER", href: "/track-order" }, { label: "ACCOUNT", href: "/account" }].map(
                (item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-[12px] tracking-[0.14em] uppercase text-white/90 hover:text-[#DFC28F] font-medium"
                  >
                    {item.label}
                  </Link>
                )
              )}
            </nav>
            <div className="mt-auto pt-5 border-t border-white/10 text-[11px] text-white/55">
              <p className="uppercase tracking-[0.1em]">{SITE_CONFIG.tagline}</p>
              <p className="mt-1">{SITE_CONFIG.email}</p>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
