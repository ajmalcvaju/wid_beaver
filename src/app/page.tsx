import { HeroSection } from "@/components/home/HeroSection";
import { TrustStrip } from "@/components/home/TrustStrip";
import { DarkStorySection } from "@/components/home/DarkStorySection";
import {
  BestSellersSection,
  NewArrivalsSection,
  FeaturedProductsSection,
} from "@/components/home/BestSellersSection";
import { PackagingShowcaseSection } from "@/components/home/PackagingShowcaseSection";
import { CommunitySection } from "@/components/home/CommunitySection";
import { PageBannerSlot } from "@/components/banners/PageBannerSlot";
import { SEED_PRODUCTS } from "@/data/seed";

export default function HomePage() {
  const bestSellers = SEED_PRODUCTS.filter((p) => p.bestSeller);

  return (
    <>
      <HeroSection />
      <PageBannerSlot pageType="HOME" position="top" />
      <TrustStrip />
      <DarkStorySection />
      <PageBannerSlot pageType="HOME" position="middle" />
      <BestSellersSection products={bestSellers} />
      <NewArrivalsSection products={SEED_PRODUCTS} />
      <FeaturedProductsSection products={SEED_PRODUCTS} />
      <PackagingShowcaseSection />
      <CommunitySection />
      <PageBannerSlot pageType="HOME" position="bottom" />
    </>
  );
}
