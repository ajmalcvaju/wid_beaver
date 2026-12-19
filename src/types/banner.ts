export type BannerPageType =
  | "HOME"
  | "COMBOS"
  | "SHOP_ALL"
  | "COMPARE"
  | "ABOUT_US"
  | "FAQ"
  | "TRACK_ORDER"
  | "ACCOUNT"
  | "PRODUCT_DETAILS";

export type BannerDestinationType =
  | "HOME"
  | "COMBOS"
  | "SHOP_ALL"
  | "COMPARE"
  | "PRODUCT_DETAILS"
  | "ABOUT_US"
  | "FAQ"
  | "TRACK_ORDER"
  | "ACCOUNT"
  | "EXTERNAL_URL"
  | "CUSTOM_URL";

export type BannerVisibilityMode = "selected" | "except";
export type BannerProductVisibilityMode = "all" | "selected";
export type BannerDisplayType = "carousel" | "sections";
export type BannerDisplayPosition = "top" | "middle" | "bottom";
export type BannerStatus = "draft" | "active" | "inactive" | "scheduled" | "expired";
export type BannerTextAlignment = "left" | "center" | "right";
export type BannerTextPosition = "top" | "center" | "bottom";
export type BannerHeadingSize = "sm" | "md" | "lg" | "xl";
export type BannerSubtitleSize = "sm" | "md" | "lg";
export type BannerButtonStyle = "dark" | "light" | "outline" | "gold";
export type BannerMediaType = "image" | "video";

export interface BannerMediaSlide {
  id: string;
  mediaType: BannerMediaType;
  desktopUrl: string;
  mobileUrl?: string;
}

export interface Banner {
  id: string;
  bannerName: string;
  description?: string;
  mediaType?: BannerMediaType;
  desktopImage: string;
  mobileImage?: string;
  mediaSlides?: BannerMediaSlide[];
  altText: string;

  // Text content (all optional — image-only banners supported)
  heading?: string;
  subtitle?: string;
  textAlignment: BannerTextAlignment;
  textPosition: BannerTextPosition;
  textColor: string;
  headingSize: BannerHeadingSize;
  subtitleSize: BannerSubtitleSize;
  buttonStyle: BannerButtonStyle;
  overlayOpacity: number; // 0 to 80 (%)

  // CTA Button configuration
  buttonText?: string;
  destinationType: BannerDestinationType;
  destinationUrl?: string;
  destinationProductId?: string;
  buttonTarget: "_self" | "_blank";

  // Page & Product Visibility
  selectedPages: BannerPageType[];
  visibilityMode: BannerVisibilityMode;
  productVisibilityMode: BannerProductVisibilityMode;
  selectedProductIds: string[];

  // Display & Carousel
  displayType: BannerDisplayType;
  displayPosition: BannerDisplayPosition;
  displayOrder: number;
  carouselAutoSlide: boolean;
  carouselIntervalMs: number;

  // Scheduling & Status
  status: BannerStatus;
  startDate?: string; // ISO string
  endDate?: string; // ISO string

  createdAt: string;
  updatedAt: string;
}

export const BANNER_PAGES: { id: BannerPageType; label: string; route: string }[] = [
  { id: "HOME", label: "HOME", route: "/" },
  { id: "COMBOS", label: "COMBOS", route: "/collections/combos" },
  { id: "SHOP_ALL", label: "SHOP ALL", route: "/shop" },
  { id: "COMPARE", label: "COMPARE", route: "/compare" },
  { id: "ABOUT_US", label: "ABOUT US", route: "/about" },
  { id: "FAQ", label: "FAQ", route: "/faq" },
  { id: "TRACK_ORDER", label: "TRACK ORDER", route: "/track-order" },
  { id: "ACCOUNT", label: "ACCOUNT", route: "/account" },
  { id: "PRODUCT_DETAILS", label: "PRODUCT DETAILS PAGE", route: "/products" },
];

export const DESTINATION_OPTIONS: {
  id: BannerDestinationType;
  label: string;
  defaultRoute?: string;
}[] = [
  { id: "HOME", label: "Homepage", defaultRoute: "/" },
  { id: "COMBOS", label: "Combos", defaultRoute: "/collections/combos" },
  { id: "SHOP_ALL", label: "Shop All", defaultRoute: "/shop" },
  { id: "COMPARE", label: "Compare", defaultRoute: "/compare" },
  { id: "PRODUCT_DETAILS", label: "Product Details" },
  { id: "ABOUT_US", label: "About Us", defaultRoute: "/about" },
  { id: "FAQ", label: "FAQ", defaultRoute: "/faq" },
  { id: "TRACK_ORDER", label: "Track Order", defaultRoute: "/track-order" },
  { id: "ACCOUNT", label: "Account", defaultRoute: "/account" },
  { id: "EXTERNAL_URL", label: "External Website URL" },
  { id: "CUSTOM_URL", label: "Custom URL" },
];
