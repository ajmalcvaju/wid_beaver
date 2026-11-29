import { notFound } from "next/navigation";
import { SEED_COLLECTIONS, SEED_PRODUCTS } from "@/data/seed";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";
import { buildMetadata } from "@/lib/seo";

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return SEED_COLLECTIONS.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: CollectionPageProps) {
  const { slug } = await params;
  const found = SEED_COLLECTIONS.find((c) => c.slug === slug);
  if (!found) return buildMetadata({ title: "Collection" });
  return buildMetadata({
    title: found.name,
    description: found.description,
    path: `/collections/${found.slug}`,
  });
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;
  const found = SEED_COLLECTIONS.find((c) => c.slug === slug);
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
