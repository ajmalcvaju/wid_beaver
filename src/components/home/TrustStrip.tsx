import { Sparkles, Clock, Leaf, Shield, Heart } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";

const ICON_MAP = {
  sparkles: Sparkles,
  clock: Clock,
  leaf: Leaf,
  shield: Shield,
  heart: Heart,
} as const;

export function TrustStrip() {
  return (
    <section
      aria-label="Brand Promises"
      className="w-full bg-[#E2D9CE] py-9 sm:py-10"
    >
      <div className="max-w-[1360px] mx-auto px-5 sm:px-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-7 gap-x-4 sm:gap-x-6 text-center">
        {SITE_CONFIG.trustStrip.map((item, idx) => {
          const Icon = ICON_MAP[item.icon];
          const isLastOdd = idx === SITE_CONFIG.trustStrip.length - 1;
          return (
            <div
              key={item.title}
              className={`flex flex-col items-center justify-start ${
                isLastOdd ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              <Icon className="w-[20px] h-[20px] stroke-[1.4] text-[#9E8156]" />
              <h2 className="mt-2.5 text-[10px] sm:text-[11px] font-semibold tracking-[0.09em] sm:tracking-[0.12em] uppercase text-[#211A16] whitespace-nowrap">
                {item.title}
              </h2>
              <p className="mt-1 text-[10.5px] sm:text-[11px] text-[#6B5F56]">
                {item.subtitle}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
