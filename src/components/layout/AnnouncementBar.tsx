"use client";

import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { useStore } from "@/context/StoreContext";

export function AnnouncementBar() {
  const { settings } = useStore();

  return (
    <div className="w-full bg-[#EFE8DC] text-[#14110F] border-b border-[#D8CEBE] h-[34px] flex items-center">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 flex items-center justify-between text-[10px] tracking-[0.11em] uppercase font-medium">
        <p className="truncate">
          {settings.announcementText || SITE_CONFIG.announcement.text}
        </p>
        <Link
          href={SITE_CONFIG.announcement.rightLinkHref}
          className="text-[#14110F] underline decoration-[#A98B5E] underline-offset-4 hover:text-[#8C6D3F] transition-colors shrink-0 ml-4"
        >
          {SITE_CONFIG.announcement.rightLinkLabel}
        </Link>
      </div>
    </div>
  );
}
