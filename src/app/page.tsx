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

export default function HomePage() {
  return (
    <>
      <PageBannerSlot pageType="HOME" position="top" />
      <TrustStrip />
      <DarkStorySection />
      <PageBannerSlot pageType="HOME" position="middle" />
      <BestSellersSection products={[]} />
      <NewArrivalsSection products={[]} />
      <FeaturedProductsSection products={[]} />
      <PackagingShowcaseSection />
      <CommunitySection />
      <PageBannerSlot pageType="HOME" position="bottom" />
    </>
  );
}
