import type { Metadata } from "next";
import { Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/context/StoreContext";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { GlobalOverlays } from "@/components/layout/GlobalOverlays";
import { GlobalRouteBanners } from "@/components/banners/GlobalRouteBanners";
import {
  buildMetadata,
  getOrganizationJsonLd,
  getWebsiteJsonLd,
} from "@/lib/seo";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = buildMetadata({});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const orgJsonLd = getOrganizationJsonLd();
  const webJsonLd = getWebsiteJsonLd();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${playfair.variable} ${inter.variable}`}
    >
      <head>
        <link rel="preload" as="image" href="/images/wildbeaver-logo.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(sessionStorage.getItem('wb_intro_seen_v1')||location.pathname.indexOf('/admin')===0){document.documentElement.dataset.wbIntro='skip';}}catch(e){}`,
          }}
        />
        <link
          rel="preconnect"
          href="https://res.cloudinary.com"
          crossOrigin="anonymous"
        />
        <link rel="dns-prefetch" href="https://res.cloudinary.com" />
        <link
          rel="preconnect"
          href="https://firestore.googleapis.com"
          crossOrigin="anonymous"
        />
        <link rel="dns-prefetch" href="https://firestore.googleapis.com" />
      </head>
      <body className="min-h-screen flex flex-col bg-[#F8F5F0] text-[#211A16] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(webJsonLd) }}
        />
        <StoreProvider>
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
        </StoreProvider>
      </body>
    </html>
  );
}
