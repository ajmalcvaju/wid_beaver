import React from "react";

interface WildBeaverMarkProps {
  variant?: "dark" | "light";
  layout?: "horizontal" | "stacked";
  showTrademark?: boolean;
  className?: string;
}

/**
 * WildBeaver illustrated brand logo (transparent PNG).
 * Renders in dark espresso ink on light surfaces and inverted crisp white on dark surfaces.
 */
export function WildBeaverMark({
  variant = "dark",
  layout = "horizontal",
  showTrademark = false,
  className = "",
}: WildBeaverMarkProps) {
  const isStacked = layout === "stacked";

  return (
    <span className={`inline-flex items-center select-none ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={isStacked ? "/images/wildbeaver-logo-stacked.png" : "/images/wildbeaver-logo.png"}
        alt="WILDBEAVER"
        width={isStacked ? 472 : 974}
        height={isStacked ? 270 : 199}
        className={`${
          isStacked ? "h-[44px] sm:h-[52px]" : "h-[28px] sm:h-[36px]"
        } w-auto object-contain ${
          variant === "light" ? "brightness-0 invert" : ""
        }`}
      />
      {showTrademark && (
        <span
          className={`text-[8px] -ml-0.5 self-start mt-1 opacity-75 font-sans tracking-normal ${
            variant === "light" ? "text-[#F8F5F0]" : "text-[#211A16]"
          }`}
        >
          TM
        </span>
      )}
    </span>
  );
}
