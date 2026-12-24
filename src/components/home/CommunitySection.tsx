"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { BadgeCheck, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import type { ProductReview } from "@/types/review";
import { subscribeCommunityReviews } from "@/lib/firebase/reviews";

export function CommunitySection() {
  const { communityMedia } = SITE_CONFIG;
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const unsub = subscribeCommunityReviews((list) => {
      setReviews(list);
      setActiveIndex((prev) => (list.length === 0 ? 0 : Math.min(prev, list.length - 1)));
    });
    return () => unsub();
  }, []);

  // Only show genuine customer reviews selected by Admin in Review Management
  if (reviews.length === 0) {
    return null;
  }

  const safeIndex = activeIndex >= reviews.length ? 0 : activeIndex;
  const current = reviews[safeIndex];
  const rating = Math.max(1, Math.min(5, Math.round(current.rating || 5)));
  const quote =
    current.reviewText?.trim() ||
    current.reviewTitle?.trim() ||
    "";
  const showcaseImage = current.images?.[0]?.url || communityMedia.image;
  const showcaseAlt = current.images?.[0]?.url
    ? `${current.customerName} wearing ${current.productName}`
    : communityMedia.alt;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? reviews.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev === reviews.length - 1 ? 0 : prev + 1));
  };

  return (
    <section
      aria-label="Our Community"
      className="w-full bg-[#F8F5F0] py-14 lg:py-24"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10 grid grid-cols-1 lg:grid-cols-12 gap-9 lg:gap-12 items-center">
        {/* Left Testimonial Carousel */}
        <div className="lg:col-span-5 text-center lg:text-left">
          <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56] font-medium">
            OUR COMMUNITY
          </p>

          {/* Gold Stars */}
          <div
            aria-label={`${rating} out of 5 stars`}
            className="mt-3.5 flex items-center justify-center lg:justify-start gap-1 text-[#A98B5E]"
          >
            {Array.from({ length: 5 }).map((_, idx) => (
              <Star
                key={idx}
                className={`w-3.5 h-3.5 ${
                  idx < rating
                    ? "fill-[#A98B5E] text-[#A98B5E]"
                    : "text-[#D8CFC4]"
                }`}
              />
            ))}
          </div>

          <blockquote className="mt-4 lg:mt-5 font-serif text-[21px] sm:text-[26px] lg:text-[30px] leading-[1.42] lg:leading-[1.35] text-[#211A16] font-normal max-w-[360px] sm:max-w-[520px] lg:max-w-none mx-auto lg:mx-0">
            &ldquo;{quote}&rdquo;
          </blockquote>

          <div className="mt-4 lg:mt-5 flex flex-wrap items-center justify-center lg:justify-start gap-x-2 gap-y-1 text-[10.5px] tracking-[0.14em] uppercase text-[#6B5F56] font-medium">
            <span>— {current.customerName}</span>
            {current.verifiedPurchase && (
              <span className="inline-flex items-center gap-1 text-[#8F7040]">
                <BadgeCheck className="w-3.5 h-3.5" />
                Verified Buyer
              </span>
            )}
          </div>
          {current.productName && (
            <p className="mt-1 text-[11px] text-[#8A7D72]">
              {current.productName}
            </p>
          )}

          {/* Circular Outlined Carousel Controls */}
          {reviews.length > 1 && (
            <div className="mt-6 lg:mt-7 flex items-center justify-center lg:justify-start gap-2.5">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous testimonial"
                className="w-9 h-9 rounded-full border border-[#D8CFC4] flex items-center justify-center text-[#211A16] hover:border-[#211A16] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 stroke-[1.5]" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next testimonial"
                className="w-9 h-9 rounded-full border border-[#D8CFC4] flex items-center justify-center text-[#211A16] hover:border-[#211A16] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 stroke-[1.5]" />
              </button>
            </div>
          )}
        </div>

        {/* Right Lifestyle Showcase Card */}
        <div className="lg:col-span-7 lg:pl-8">
          <div className="rounded-[12px] overflow-hidden bg-[#0A0908] shadow-[0_14px_34px_rgba(33,26,22,0.14)]">
            <div className="relative aspect-[16/10] w-full">
              <Image
                src={showcaseImage}
                alt={showcaseAlt}
                fill
                quality={85}
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="object-cover object-center"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
