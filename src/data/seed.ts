import type {
  Category,
  Collection,
  Coupon,
  Product,
  Review,
  StoreSettings,
} from "@/types/ecommerce";

export const SEED_CATEGORIES: Category[] = [
  {
    id: "cat-tshirts",
    slug: "t-shirts",
    name: "Heavyweight T-Shirts",
    description: "240 GSM 100% combed cotton tees with bold monochrome WildBeaver artwork.",
    image: "/images/products/untamed-black.jpg",
  },
  {
    id: "cat-oversized",
    slug: "oversized",
    name: "Oversized Tees",
    description: "Drop-shoulder relaxed silhouettes engineered for rugged everyday wear.",
    image: "/images/products/invicto-charcoal.jpg",
  },
  {
    id: "cat-combos",
    slug: "combos",
    name: "Combo Packs",
    description: "Curated multi-tee packs in WildBeaver's signature monochrome palette.",
    image: "/images/products/ridge-white.jpg",
  },
];

export const SEED_COLLECTIONS: Collection[] = [
  {
    id: "col-best-sellers",
    slug: "best-sellers",
    name: "Our Best Sellers",
    description: "The core WildBeaver silhouettes worn and re-ordered by our community.",
  },
  {
    id: "col-new-arrivals",
    slug: "new-arrivals",
    name: "New Arrivals",
    description: "Fresh heavyweight drops featuring The Untamed Beaver and Beaver Tail marks.",
  },
  {
    id: "col-combos",
    slug: "combos",
    name: "Combo Packs",
    description: "Save on curated 2-pack and 3-pack heavyweight WildBeaver sets.",
  },
];

// Static demo products removed — all products are loaded dynamically from Firestore (/admin).
export const SEED_PRODUCTS: Product[] = [];

export const SEED_COUPONS: Coupon[] = [
  {
    id: "cpn-wild10",
    code: "WILD10",
    type: "percentage",
    value: 10,
    minOrderAmount: 999,
    active: true,
  },
  {
    id: "cpn-first200",
    code: "FIRST200",
    type: "fixed",
    value: 200,
    minOrderAmount: 1499,
    active: true,
  },
];

// Static demo reviews removed — all reviews are loaded dynamically from Firestore.
export const SEED_REVIEWS: Review[] = [];

export const DEFAULT_PRODUCT_CATEGORIES = [
  {
    slug: "t-shirts",
    name: "Heavyweight Tees",
    badge: "240 GSM",
    description:
      "Structured 240 GSM 100% combed cotton crewnecks with dense ribbed collars and bold monochrome marks.",
    image: "/images/products/untamed-black.jpg",
    href: "/shop/t-shirts",
    showInHome: true,
    homeOrder: 1 as const,
  },
  {
    slug: "oversized",
    name: "Oversized Tees",
    badge: "260 GSM",
    description:
      "Relaxed drop-shoulder 260 GSM silhouettes engineered for effortless modern drape and lasting shape.",
    image: "/images/products/invicto-charcoal.jpg",
    href: "/shop/oversized",
    showInHome: true,
    homeOrder: 2 as const,
  },
  {
    slug: "new-arrivals",
    name: "Graphic & New Drops",
    badge: "LIMITED",
    description:
      "Fresh untamed ridge prints, sun-washed tones, and signature WildBeaver back artwork.",
    image: "/images/products/ombre-sand.jpg",
    href: "/collections/new-arrivals",
    showInHome: true,
    homeOrder: 3 as const,
  },
  {
    slug: "combos",
    name: "Combo Packs",
    badge: "VALUE SETS",
    description:
      "Curated 2-pack and 3-pack monochrome heavyweight bundles built to upgrade your daily rotation.",
    image: "/images/products/ridge-white.jpg",
    href: "/shop/combos",
    showInHome: true,
    homeOrder: 4 as const,
  },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  heroVideoMp4: "/videos/hero-video.mp4",
  heroVideoWebm: "/videos/hero-video.webm",
  heroPoster: "/images/hero-poster.jpg",
  heroHeadlineLine1: "BUILT WILD",
  heroHeadlineLine2: "LIVE FREE",
  heroSubtitle: "Rugged Outdoor Tees. Untamed Spirit.",
  announcementText: "FREE SHIPPING ON ORDERS ₹1,499 & ABOVE",
  productCategories: DEFAULT_PRODUCT_CATEGORIES,
  codEnabled: true,
  freeShippingThreshold: 1499,
  flatShippingRate: 50,
};

export const SIZE_CHART = [
  { size: "S", chest: '40"', length: '27.5"', shoulder: '18.5"' },
  { size: "M", chest: '42"', length: '28.5"', shoulder: '19.5"' },
  { size: "L", chest: '44"', length: '29.5"', shoulder: '20.5"' },
  { size: "XL", chest: '46"', length: '30.5"', shoulder: '21.5"' },
];
