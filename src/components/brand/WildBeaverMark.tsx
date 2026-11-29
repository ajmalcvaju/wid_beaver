import React from "react";

interface WildBeaverMarkProps {
  variant?: "dark" | "light";
  showTrademark?: boolean;
  className?: string;
}

/**
 * Monochrome WildBeaver brand mark (Beaver Tail icon + tracked serif wordmark)
 * proportioned identically to the AYAAN mark in the reference header & footer.
 */
export function WildBeaverMark({
  variant = "dark",
  showTrademark = false,
  className = "",
}: WildBeaverMarkProps) {
  const color = variant === "dark" ? "#211A16" : "#F8F5F0";

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none ${className}`}
      style={{ color }}
    >
      {/* Standalone Textured Beaver Tail Icon from WildBeaver Brochure */}
      <svg
        width="18"
        height="14"
        viewBox="0 0 28 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M2.5 10.5C2.5 5.2 9 2 17.2 2.4C22.4 2.7 26 5.8 26 10.2C26 14.8 21.8 17.8 16.2 17.8C8.4 17.8 2.5 15.1 2.5 10.5Z"
          stroke="currentColor"
          strokeWidth="1.9"
        />
        <path
          d="M5 10.2H24.2M9.5 4.8L13 10.2L9.5 15.4M15.2 3.8L18.8 10.2L15.2 16.4M20.2 5.2L22.8 10.2L20.2 15.0"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-serif text-[13px] sm:text-[17px] tracking-[0.16em] sm:tracking-[0.22em] font-medium leading-none uppercase">
        WILDBEAVER
      </span>
      {showTrademark && (
        <span className="text-[8px] -ml-1.5 -mt-2 opacity-75 font-sans tracking-normal">
          TM
        </span>
      )}
    </span>
  );
}
