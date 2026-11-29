import type {
  Banner,
  BannerDestinationType,
  BannerPageType,
  BannerStatus,
} from "@/types/banner";
import { SEED_PRODUCTS } from "@/data/seed";
import type { Product } from "@/types/ecommerce";

const STATIC_SLUGS = new Set(SEED_PRODUCTS.map((p) => p.slug));

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
]);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

/** Validate uploaded banner image format and size */
export function validateBannerImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Unsupported image format. Please upload JPG, PNG, WebP, or AVIF.";
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return "Image file is too large (max 5 MB).";
  }
  return null;
}

/** Sanitize and validate URLs to prevent unsafe redirects (javascript:, data:, etc.) */
export function sanitizeBannerUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Relative internal path
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  // External HTTP(S) URL
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/** Resolve final CTA URL from destinationType, destinationUrl, and optional product */
export function resolveBannerCtaUrl(
  destinationType: BannerDestinationType,
  destinationUrl?: string,
  destinationProductId?: string,
  products: Product[] = SEED_PRODUCTS
): string {
  switch (destinationType) {
    case "HOME":
      return "/";
    case "COMBOS":
      return "/collections/combos";
    case "SHOP_ALL":
      return "/shop";
    case "COMPARE":
      return "/compare";
    case "ABOUT_US":
      return "/about";
    case "FAQ":
      return "/faq";
    case "TRACK_ORDER":
      return "/track-order";
    case "ACCOUNT":
      return "/account";
    case "PRODUCT_DETAILS": {
      const prod = products.find((p) => p.id === destinationProductId);
      if (!prod) return "/shop";
      return STATIC_SLUGS.has(prod.slug)
        ? `/products/${prod.slug}`
        : `/product?slug=${encodeURIComponent(prod.slug)}`;
    }
    case "EXTERNAL_URL":
    case "CUSTOM_URL":
      return sanitizeBannerUrl(destinationUrl) || "/shop";
    default:
      return "/shop";
  }
}

/** Compute effective live status taking startDate & endDate into account */
export function getEffectiveBannerStatus(
  banner: Pick<Banner, "status" | "startDate" | "endDate">,
  now: Date = new Date()
): BannerStatus {
  if (banner.status === "draft") return "draft";
  if (banner.status === "inactive") return "inactive";

  const nowMs = now.getTime();
  const startMs = banner.startDate ? Date.parse(banner.startDate) : NaN;
  const endMs = banner.endDate ? Date.parse(banner.endDate) : NaN;

  if (!Number.isNaN(endMs) && nowMs > endMs) {
    return "expired";
  }
  if (!Number.isNaN(startMs) && nowMs < startMs) {
    return "scheduled";
  }
  return "active";
}

/** Map a Next.js pathname to one of the 9 existing BannerPageTypes */
export function resolvePageTypeFromPathname(pathname: string): BannerPageType | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return "HOME";
  if (clean === "/collections/combos" || clean === "/shop/combos") return "COMBOS";
  if (
    clean === "/shop" ||
    clean.startsWith("/shop/") ||
    clean.startsWith("/collections/")
  ) {
    return "SHOP_ALL";
  }
  if (clean === "/compare") return "COMPARE";
  if (clean === "/about") return "ABOUT_US";
  if (clean === "/faq") return "FAQ";
  if (clean === "/track-order") return "TRACK_ORDER";
  if (clean === "/account") return "ACCOUNT";
  if (clean.startsWith("/products/") || clean === "/product") {
    return "PRODUCT_DETAILS";
  }
  return null;
}

/**
 * Determine all eligible banners for a given pageType (and optional productId).
 * Enforces:
 * - Published & active schedule (never draft, inactive, future scheduled, or expired)
 * - Page visibility mode ("selected" vs "except")
 * - Product details visibility ("all" vs "selected" productIds)
 * - Deduplication by banner ID
 * - Sorting by displayOrder ascending (then createdAt descending)
 */
export function getEligibleBannersForPage(
  banners: Banner[],
  pageType: BannerPageType,
  productId?: string,
  now: Date = new Date()
): Banner[] {
  const seen = new Set<string>();

  return banners
    .filter((b) => {
      if (!b.id || seen.has(b.id)) return false;

      // 1. Must be effectively active right now
      const effective = getEffectiveBannerStatus(b, now);
      if (effective !== "active") return false;

      // 2. Page visibility check
      const isSelected = b.selectedPages.includes(pageType);
      const pageMatches =
        b.visibilityMode === "selected" ? isSelected : !isSelected;
      if (!pageMatches) return false;

      // 3. Product Details special visibility check
      if (pageType === "PRODUCT_DETAILS") {
        if (b.productVisibilityMode === "selected") {
          if (!productId || !b.selectedProductIds.includes(productId)) {
            return false;
          }
        }
      }

      seen.add(b.id);
      return true;
    })
    .sort((a, b) => {
      if (a.displayOrder !== b.displayOrder) {
        return a.displayOrder - b.displayOrder;
      }
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
}

export function getPageLabel(pageType: BannerPageType): string {
  switch (pageType) {
    case "HOME":
      return "HOME";
    case "COMBOS":
      return "COMBOS";
    case "SHOP_ALL":
      return "SHOP ALL";
    case "COMPARE":
      return "COMPARE";
    case "ABOUT_US":
      return "ABOUT US";
    case "FAQ":
      return "FAQ";
    case "TRACK_ORDER":
      return "TRACK ORDER";
    case "ACCOUNT":
      return "ACCOUNT";
    case "PRODUCT_DETAILS":
      return "PRODUCT DETAILS";
  }
}
