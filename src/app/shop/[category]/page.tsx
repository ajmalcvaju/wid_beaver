import { notFound } from "next/navigation";
import { SEED_CATEGORIES, SEED_PRODUCTS } from "@/data/seed";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";
import { buildMetadata } from "@/lib/seo";

interface CategoryPageProps {
  params: Promise<{ category: string }>;
}

export async function generateStaticParams() {
  return SEED_CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: CategoryPageProps) {
  const { category } = await params;
  const found = SEED_CATEGORIES.find((c) => c.slug === category);
  if (!found) return buildMetadata({ title: "Shop" });
  return buildMetadata({
    title: found.name,
    description: found.description,
    path: `/shop/${found.slug}`,
  });
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { category } = await params;
  const found = SEED_CATEGORIES.find((c) => c.slug === category);
  if (!found) notFound();

  return (
    <ShopCatalogClient
      products={SEED_PRODUCTS}
      initialCategory={found.slug}
      title={found.name}
      description={found.description}
    />
  );
}
