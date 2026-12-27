"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { useStore } from "@/context/StoreContext";
import { DEFAULT_PRODUCT_CATEGORIES } from "@/data/seed";

export function PackagingShowcaseSection() {
  const { packagingShowcase } = SITE_CONFIG;
  const { settings } = useStore();

  const rawCategories =
    settings?.productCategories && settings.productCategories.length > 0
      ? settings.productCategories
      : DEFAULT_PRODUCT_CATEGORIES;

  // Check if admin has explicitly configured showInHome flags
  const hasExplicitHomeConfig = rawCategories.some(
    (c) => typeof c.showInHome === "boolean"
  );

  const defaultBySlug = new Map(
    DEFAULT_PRODUCT_CATEGORIES.map((d) => [d.slug, d])
  );

  const homeItems = hasExplicitHomeConfig
    ? rawCategories
        .filter((c) => c.showInHome)
        .sort((a, b) => (a.homeOrder || 99) - (b.homeOrder || 99))
        .slice(0, 4)
        .map((c) => {
          const def = defaultBySlug.get(c.slug);
          return {
            title: c.name,
            badge: c.badge ?? def?.badge ?? "",
            description: c.description ?? def?.description ?? "",
            image: c.image || def?.image || "/images/products/untamed-black.jpg",
            href: c.href || def?.href || `/shop/${c.slug}`,
          };
        })
    : packagingShowcase.items;

  if (homeItems.length === 0) return null;

  const gridColsClass =
    homeItems.length === 1
      ? "grid-cols-1 max-w-[360px] mx-auto"
      : homeItems.length === 2
      ? "grid-cols-1 sm:grid-cols-2 max-w-[740px] mx-auto"
      : homeItems.length === 3
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";

  return (
    <section
      aria-labelledby="tshirt-categories-heading"
      className="w-full bg-[#F8F5F0] border-t border-[#EAE2D8] py-16 lg:py-20 overflow-hidden"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Giant Watermarked Title + Centered Heading + Italic Subtitle */}
        <div className="relative text-center">
          <p
            aria-hidden="true"
            className="font-serif uppercase text-[34px] sm:text-[58px] lg:text-[82px] tracking-[0.12em] text-[#211A16]/[0.045] leading-none select-none whitespace-nowrap overflow-hidden"
          >
            {packagingShowcase.watermark}
          </p>
          <h2
            id="tshirt-categories-heading"
            className="relative z-10 -mt-5 sm:-mt-8 lg:-mt-10 font-serif text-[20px] sm:text-[23px] tracking-[0.2em] uppercase text-[#211A16] font-normal"
          >
            {packagingShowcase.brandTitle}
          </h2>
          <p className="mt-3 font-serif italic text-[13px] sm:text-[14px] text-[#6B5F56]">
            {packagingShowcase.subtitle}
          </p>
        </div>

        {/* Dynamic T-Shirt Category Cards (Admin Slots 1–4) */}
        <div className={`mt-11 grid ${gridColsClass} gap-6`}>
          {homeItems.map((item) => (
            <Link
              key={item.title + item.href}
              href={item.href}
              className="group rounded-2xl bg-[#EAE3DA] border border-[#E2D9CE] p-3.5 pb-6 shadow-[0_2px_10px_rgba(33,26,22,0.03)] hover:shadow-[0_14px_32px_rgba(33,26,22,0.09)] hover:border-[#CBBFB0] transition-all duration-300 flex flex-col"
            >
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#DDD4C8]">
                <Image
                  src={item.image}
                  alt={`WildBeaver ${item.title}`}
                  fill
                  quality={80}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                />
                {item.badge && (
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#211A16]/85 backdrop-blur-xs text-[#F8F5F0] text-[9.5px] font-semibold tracking-[0.14em] uppercase">
                    {item.badge}
                  </span>
                )}
              </div>

              <h3 className="mt-5 text-center text-[12.5px] font-semibold tracking-[0.13em] uppercase text-[#211A16] group-hover:text-[#A98B5E] transition-colors">
                {item.title}
              </h3>

              {item.description && (
                <p className="mt-2 text-center text-[11.5px] leading-[1.6] text-[#6B5F56] px-2 flex-1">
                  {item.description}
                </p>
              )}

              <span className="mt-4 inline-flex items-center justify-center gap-1.5 text-[10.5px] font-semibold tracking-[0.15em] uppercase text-[#211A16] group-hover:text-[#A98B5E] transition-colors">
                Shop Category
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
