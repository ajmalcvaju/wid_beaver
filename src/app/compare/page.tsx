import { SEED_PRODUCTS } from "@/data/seed";
import { buildMetadata } from "@/lib/seo";
import { CompareTeesClient } from "@/components/products/CompareTeesClient";

export const metadata = buildMetadata({
  title: "Compare T-Shirts",
  description:
    "Compare WildBeaver heavyweight 240 GSM and 260 GSM oversized tees side-by-side by fabric weight, fit, artwork, and price.",
  path: "/compare",
});

export default function ComparePage() {
  return <CompareTeesClient initialProducts={SEED_PRODUCTS} />;
}
