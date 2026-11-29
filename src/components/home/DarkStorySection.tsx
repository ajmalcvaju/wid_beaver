import Link from "next/link";
import { Sparkles, Award, Hourglass } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";

const PILLAR_ICONS = {
  sparkles: Sparkles,
  award: Award,
  hourglass: Hourglass,
} as const;

export function DarkStorySection() {
  const { darkStory } = SITE_CONFIG;

  return (
    <section
      aria-label="Craftsmanship"
      className="w-full bg-[#000000] text-[#F8F5F0] py-20 lg:py-24"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
        {/* Left Story Column */}
        <div className="lg:col-span-5 text-center lg:text-left">
          <h2 className="font-serif font-bold uppercase text-[34px] sm:text-[42px] leading-[1.14] tracking-[0.03em] text-[#F8F5F0]">
            {darkStory.headingLine1}
            <br />
            {darkStory.headingLine2}
          </h2>
          <p className="mt-4 text-[13.5px] leading-[1.7] text-[#C7BEB5] max-w-[360px] mx-auto lg:mx-0">
            {darkStory.body}
          </p>
          <Link
            href={darkStory.ctaHref}
            className="mt-7 inline-flex items-center justify-center border border-[#F8F5F0]/30 px-9 py-3.5 text-[11px] tracking-[0.16em] uppercase text-[#F8F5F0] hover:border-[#C4A46E] hover:text-[#C4A46E] transition-colors rounded-none"
          >
            {darkStory.ctaLabel}
          </Link>
        </div>

        {/* Right 3-Column Pillars */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-8 lg:gap-6 text-center lg:pt-8">
          {darkStory.pillars.map((pillar) => {
            const Icon = PILLAR_ICONS[pillar.icon];
            return (
              <div
                key={pillar.title}
                className="flex flex-col items-center justify-start"
              >
                <Icon className="w-[20px] h-[20px] stroke-[1.4] text-[#A98B5E]" />
                <h3 className="mt-3.5 text-[11px] font-semibold tracking-[0.12em] uppercase text-[#F8F5F0]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-[12px] leading-[1.6] text-[#A69C92] max-w-[215px]">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
