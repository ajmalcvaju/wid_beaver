"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { GlobalOverlays } from "@/components/layout/GlobalOverlays";
import { GlobalRouteBanners } from "@/components/banners/GlobalRouteBanners";

export function StorefrontShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin");

  if (isAdminRoute) {
    return <main className="flex-1 min-h-screen">{children}</main>;
  }

  return (
    <>
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <GlobalRouteBanners position="top" />
        {children}
        <GlobalRouteBanners position="middle" />
        <GlobalRouteBanners position="bottom" />
      </main>
      <Footer />
      <GlobalOverlays />
    </>
  );
}
