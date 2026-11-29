"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Search, User, ShoppingBag, Menu, X } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { WildBeaverMark } from "@/components/brand/WildBeaverMark";
import { useStore } from "@/context/StoreContext";

export function Header() {
  const { cartCount, openCart, openSearch, user } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-[#F8F5F0] border-b border-[#EAE2D8]/60">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 h-[74px] grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* Left Navigation */}
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-1.5 -ml-1.5 text-[#211A16] hover:opacity-70 transition-opacity"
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
                className="text-[11px] tracking-[0.13em] uppercase text-[#211A16] hover:text-[#A98B5E] transition-colors font-medium"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* Center Floating White Logo Card (Exact Reference Replication) */}
        <div className="justify-self-center">
          <Link
            href="/"
            aria-label="WildBeaver Home"
            className="inline-flex items-center justify-center bg-[#FFFFFF] px-3.5 sm:px-7 py-2 sm:py-2.5 rounded-[3px] shadow-[0_4px_18px_rgba(33,26,22,0.08)] hover:shadow-[0_6px_22px_rgba(33,26,22,0.12)] transition-shadow"
          >
            <WildBeaverMark variant="dark" />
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
                className="text-[11px] tracking-[0.13em] uppercase text-[#211A16] hover:text-[#A98B5E] transition-colors font-medium"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3 sm:gap-5 text-[#211A16]">
            <button
              type="button"
              onClick={openSearch}
              aria-label="Search products"
              className="hover:text-[#A98B5E] transition-colors cursor-pointer"
            >
              <Search className="w-[17px] h-[17px] stroke-[1.5]" />
            </button>

            <Link
              href="/account"
              aria-label="Customer Account"
              className="hover:text-[#A98B5E] transition-colors"
            >
              <User className="w-[17px] h-[17px] stroke-[1.5]" />
            </Link>

            <button
              type="button"
              onClick={openCart}
              aria-label="Shopping Bag"
              className="relative hover:text-[#A98B5E] transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-[17px] h-[17px] stroke-[1.5]" />
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#211A16] text-[#F8F5F0] text-[9px] font-medium flex items-center justify-center leading-none">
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
            className="absolute inset-0 bg-[#211A16]/50 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[300px] max-w-[85vw] h-full bg-[#F8F5F0] shadow-2xl flex flex-col p-6">
            <div className="flex items-center justify-between pb-5 border-b border-[#E5DDD3]">
              <WildBeaverMark variant="dark" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="p-1 text-[#211A16]"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>
            <nav className="flex flex-col gap-5 py-6">
              {[...SITE_CONFIG.navLeft, { label: "SHOP ALL", href: "/shop" }, ...SITE_CONFIG.navRight, { label: "TRACK ORDER", href: "/track-order" }, { label: "ACCOUNT", href: "/account" }].map(
                (item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-[12px] tracking-[0.14em] uppercase text-[#211A16] hover:text-[#A98B5E] font-medium"
                  >
                    {item.label}
                  </Link>
                )
              )}
            </nav>
            <div className="mt-auto pt-5 border-t border-[#E5DDD3] text-[11px] text-[#6B5F56]">
              <p className="uppercase tracking-[0.1em]">{SITE_CONFIG.tagline}</p>
              <p className="mt-1">{SITE_CONFIG.email}</p>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
