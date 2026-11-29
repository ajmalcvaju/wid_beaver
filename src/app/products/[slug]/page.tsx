import { notFound } from "next/navigation";
import { SEED_PRODUCTS, SEED_REVIEWS } from "@/data/seed";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";
import {
  buildMetadata,
  getBreadcrumbJsonLd,
  getProductJsonLd,
} from "@/lib/seo";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return SEED_PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = SEED_PRODUCTS.find((p) => p.slug === slug);
  if (!product) return buildMetadata({ title: "Product Not Found" });
  return buildMetadata({
    title: `${product.name} — ${product.subtitle}`,
    description: product.shortDescription,
    path: `/products/${product.slug}`,
    image: product.images[0],
  });
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = SEED_PRODUCTS.find((p) => p.slug === slug);
  if (!product) notFound();

  const reviews = SEED_REVIEWS.filter((r) => r.productId === product.id);
  const related = SEED_PRODUCTS.filter((p) => p.id !== product.id);

  const productJsonLd = getProductJsonLd(product);
  const breadcrumbJsonLd = getBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Shop", path: "/shop" },
    { name: product.name, path: `/products/${product.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ProductDetailClient
        product={product}
        reviews={reviews}
        relatedProducts={related}
      />
    </>
  );
}
