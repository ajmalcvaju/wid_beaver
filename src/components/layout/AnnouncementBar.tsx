"use client";

import Link from "next/link";
import { SITE_CONFIG } from "@/config/site";
import { useStore } from "@/context/StoreContext";

export function AnnouncementBar() {
  const { settings } = useStore();

  return (
    <div className="w-full bg-[#211A16] text-[#F5F2ED] h-[34px] flex items-center">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 flex items-center justify-between text-[10px] tracking-[0.09em] uppercase font-medium">
        <p className="truncate">
          {settings.announcementText || SITE_CONFIG.announcement.text}
        </p>
        <Link
          href={SITE_CONFIG.announcement.rightLinkHref}
          className="text-[#C4A46E] underline underline-offset-2 hover:text-[#DFC28F] transition-colors shrink-0 ml-4"
        >
          {SITE_CONFIG.announcement.rightLinkLabel}
        </Link>
      </div>
    </div>
  );
}
