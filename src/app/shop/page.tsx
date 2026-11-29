import { SEED_PRODUCTS } from "@/data/seed";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Shop All T-Shirts",
  description:
    "Browse all WildBeaver heavyweight 240–260 GSM combed cotton tees, oversized silhouettes, and monochrome combo packs.",
  path: "/shop",
});

export default function ShopPage() {
  return <ShopCatalogClient products={SEED_PRODUCTS} />;
}
