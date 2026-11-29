import type { Metadata } from "next";
import { SITE_CONFIG } from "@/config/site";
import type { Product } from "@/types/ecommerce";

export function buildMetadata(options: {
  title?: string;
  description?: string;
  path?: string;
  image?: string;
}): Metadata {
  const title = options.title
    ? `${options.title} | ${SITE_CONFIG.name}`
    : `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline} | Heavyweight Outdoor T-Shirts`;
  const description = options.description || SITE_CONFIG.description;
  const url = `${SITE_CONFIG.url}${options.path || ""}`;
  const image = options.image
    ? options.image.startsWith("http")
      ? options.image
      : `${SITE_CONFIG.url}${options.image}`
    : `${SITE_CONFIG.url}/images/hero-poster.jpg`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_CONFIG.name,
      type: "website",
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export function getOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_CONFIG.legalName,
    url: SITE_CONFIG.url,
    logo: `${SITE_CONFIG.url}/images/packaging/woven-tag.jpg`,
    contactPoint: {
      "@type": "ContactPoint",
      email: SITE_CONFIG.email,
      contactType: "customer service",
      areaServed: "IN",
    },
  };
}

export function getWebsiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_CONFIG.name,
    url: SITE_CONFIG.url,
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE_CONFIG.url}/shop?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };
}

export function getProductJsonLd(product: Product) {
  const inStock = product.variants.some((v) => v.inventory > 0);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${SITE_CONFIG.name} ${product.name}`,
    description: product.description,
    image: product.images.map((img) =>
      img.startsWith("http") ? img : `${SITE_CONFIG.url}${img}`
    ),
    sku: product.variants[0]?.sku || product.id,
    brand: {
      "@type": "Brand",
      name: SITE_CONFIG.name,
    },
    offers: {
      "@type": "Offer",
      url: `${SITE_CONFIG.url}/products/${product.slug}`,
      priceCurrency: SITE_CONFIG.currency,
      price: product.price,
      availability: inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: product.rating,
      reviewCount: product.reviewCount,
    },
  };
}

export function getBreadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_CONFIG.url}${item.path}`,
    })),
  };
}
