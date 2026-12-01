"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";

export function CommunitySection() {
  const { testimonials, communityMedia } = SITE_CONFIG;
  const [activeIndex, setActiveIndex] = useState(0);

  const current = testimonials[activeIndex];

  const handlePrev = () => {
    setActiveIndex((prev) =>
      prev === 0 ? testimonials.length - 1 : prev - 1
    );
  };

  const handleNext = () => {
    setActiveIndex((prev) =>
      prev === testimonials.length - 1 ? 0 : prev + 1
    );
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

          {/* 5 Gold Stars */}
          <div
            aria-label={`${current.rating} out of 5 stars`}
            className="mt-3.5 flex items-center justify-center lg:justify-start gap-1 text-[#A98B5E]"
          >
            {Array.from({ length: current.rating }).map((_, idx) => (
              <Star
                key={idx}
                className="w-3.5 h-3.5 fill-[#A98B5E] text-[#A98B5E]"
              />
            ))}
          </div>

          <blockquote className="mt-4 lg:mt-5 font-serif text-[21px] sm:text-[26px] lg:text-[30px] leading-[1.42] lg:leading-[1.35] text-[#211A16] font-normal max-w-[360px] sm:max-w-[520px] lg:max-w-none mx-auto lg:mx-0">
            &ldquo;{current.quote}&rdquo;
          </blockquote>

          <p className="mt-4 lg:mt-5 text-[10.5px] tracking-[0.14em] uppercase text-[#6B5F56] font-medium">
            — {current.author}
          </p>

          {/* Circular Outlined Carousel Controls */}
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
        </div>

        {/* Right Dark-Framed Studio Showcase Card */}
        <div className="lg:col-span-7 lg:pl-8">
          <div className="rounded-[12px] overflow-hidden bg-[#0A0908] shadow-[0_14px_34px_rgba(33,26,22,0.14)] px-2 sm:px-10">
            <div className="relative aspect-[16/10] w-full">
              <Image
                src={communityMedia.image}
                alt={communityMedia.alt}
                fill
                quality={80}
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
