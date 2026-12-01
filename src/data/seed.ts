import type {
  Category,
  Collection,
  Coupon,
  Product,
  ProductVariant,
  Review,
  StoreSettings,
  TeeSize,
} from "@/types/ecommerce";

const ALL_SIZES: TeeSize[] = ["S", "M", "L", "XL", "XXL"];

function makeVariants(
  baseSku: string,
  color: string,
  colorHex: string,
  price: number,
  compareAtPrice?: number
): ProductVariant[] {
  return ALL_SIZES.map((size, idx) => ({
    id: `${baseSku}-${size}`.toLowerCase(),
    size,
    color,
    colorHex,
    sku: `${baseSku}-${size}`,
    price,
    compareAtPrice,
    inventory: 18 + idx * 4,
  }));
}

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

export const SEED_PRODUCTS: Product[] = [
  {
    id: "wb-untamed-black",
    slug: "untamed-black-tee",
    name: "UNTAMED",
    subtitle: "240 GSM HEAVYWEIGHT",
    shortDescription:
      "Jet-black heavyweight crewneck tee featuring The Untamed Beaver back graphic and crisp chest mark.",
    description:
      "Built for rugged outdoor spirit. Cut from 240 GSM 100% combed cotton jersey with a dense ribbed collar that never loses shape. Features a crisp white high-density screen print of The Untamed Beaver standing on a rocky ridge across the back, paired with our signature woven sleeve tag.",
    category: "t-shirts",
    collections: ["best-sellers", "new-arrivals"],
    price: 1499,
    compareAtPrice: 1899,
    images: [
      "/images/products/untamed-black.jpg",
      "/images/packaging/woven-tag.jpg",
      "/images/packaging/rigid-box.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Jet Black", hex: "#141414" }],
    variants: makeVariants("WB-UNT-BLK", "Jet Black", "#141414", 1499, 1899),
    fabric: "100% Combed Cotton · 240 GSM Heavyweight",
    fit: "Relaxed Boxy Fit · Pre-Shrunk",
    careInstructions: [
      "Machine wash cold inside-out",
      "Do not bleach or iron directly on print",
      "Line dry in shade for lasting colour",
    ],
    featured: true,
    bestSeller: true,
    rating: 4.9,
    reviewCount: 64,
    createdAt: "2026-10-01T10:00:00Z",
  },
  {
    id: "wb-ridge-white",
    slug: "ridge-white-chest-print-tee",
    name: "RIDGE",
    subtitle: "240 GSM HEAVYWEIGHT",
    shortDescription:
      "Crisp optic white tee with the hand-brushed black WILDBEAVER chest wordmark and tagline.",
    description:
      "Clean, bold, and unmistakable. Our Ridge White tee showcases the hand-brushed WILDBEAVER wordmark and 'BUILT WILD · LIVE FREE' tagline across the chest in jet-black pigment ink. Finished with a stitched woven Untamed Beaver neck & sleeve tag.",
    category: "t-shirts",
    collections: ["best-sellers", "new-arrivals"],
    price: 1499,
    compareAtPrice: 1799,
    images: [
      "/images/products/ridge-white.jpg",
      "/images/packaging/woven-tag.jpg",
      "/images/packaging/paper-bag.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Optic White", hex: "#F7F7F5" }],
    variants: makeVariants("WB-RDG-WHT", "Optic White", "#F7F7F5", 1499, 1799),
    fabric: "100% Combed Cotton · 240 GSM Heavyweight",
    fit: "Regular Structured Fit · Pre-Shrunk",
    careInstructions: [
      "Machine wash cold with similar colours",
      "Do not tumble dry",
      "Steam or warm iron on reverse",
    ],
    featured: true,
    bestSeller: true,
    rating: 4.8,
    reviewCount: 51,
    createdAt: "2026-10-03T10:00:00Z",
  },
  {
    id: "wb-ombre-sand",
    slug: "ombre-sand-beaver-crest-tee",
    name: "OMBRE",
    subtitle: "240 GSM HEAVYWEIGHT",
    shortDescription:
      "Warm desert-sand heavyweight tee with minimalist monochrome Untamed Beaver chest crest.",
    description:
      "Inspired by sun-baked timber and rocky trails, the Ombre Sand tee pairs earthy neutrality with WildBeaver's sharp single-colour black screen print. Bio-washed for a broken-in handfeel from day one.",
    category: "t-shirts",
    collections: ["best-sellers"],
    price: 1499,
    compareAtPrice: 1899,
    images: [
      "/images/products/ombre-sand.jpg",
      "/images/packaging/rigid-box.jpg",
      "/images/packaging/woven-tag.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Desert Sand", hex: "#C8A986" }],
    variants: makeVariants("WB-OMB-SND", "Desert Sand", "#C8A986", 1499, 1899),
    fabric: "100% Combed Bio-Washed Cotton · 240 GSM",
    fit: "Relaxed Fit · Pre-Shrunk",
    careInstructions: [
      "Machine wash cold gentle cycle",
      "Dry flat in shade",
      "Do not dry clean",
    ],
    featured: true,
    bestSeller: true,
    rating: 4.9,
    reviewCount: 43,
    createdAt: "2026-10-05T10:00:00Z",
  },
  {
    id: "wb-invicto-charcoal",
    slug: "invicto-charcoal-oversized-tee",
    name: "INVICTO",
    subtitle: "260 GSM OVERSIZED",
    shortDescription:
      "Slate-charcoal drop-shoulder oversized tee with high-contrast white WILDBEAVER chest print.",
    description:
      "Our heaviest silhouette yet. Crafted in 260 GSM heavyweight combed jersey with an architectural drop shoulder and thick 1-inch ribbed neckline. Anchored by the crisp white WILDBEAVER chest wordmark.",
    category: "oversized",
    collections: ["best-sellers", "new-arrivals"],
    price: 1499,
    compareAtPrice: 1999,
    images: [
      "/images/products/invicto-charcoal.jpg",
      "/images/community-showcase.jpg",
      "/images/packaging/rigid-box.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Slate Charcoal", hex: "#36393C" }],
    variants: makeVariants("WB-INV-CHR", "Slate Charcoal", "#36393C", 1499, 1999),
    fabric: "100% Heavyweight French Terry Jersey · 260 GSM",
    fit: "Oversized Drop-Shoulder Fit",
    careInstructions: [
      "Cold machine wash inside-out",
      "Do not wring",
      "Hang dry on wide hanger",
    ],
    featured: true,
    bestSeller: true,
    rating: 5.0,
    reviewCount: 78,
    createdAt: "2026-10-08T10:00:00Z",
  },
  {
    id: "wb-eternal-ivory",
    slug: "eternal-ivory-tail-icon-tee",
    name: "ETERNAL",
    subtitle: "240 GSM HEAVYWEIGHT",
    shortDescription:
      "Warm bone-ivory tee featuring the standalone textured Beaver Tail emblem on the chest.",
    description:
      "Understated heritage. The Eternal Ivory tee puts WildBeaver's standalone icon — The Beaver Tail — front and centre in fine-line monochrome print. Paired with our ivory rigid box and woven collar tag.",
    category: "t-shirts",
    collections: ["best-sellers", "new-arrivals"],
    price: 1499,
    compareAtPrice: 1799,
    images: [
      "/images/products/eternal-ivory.jpg",
      "/images/packaging/woven-tag.jpg",
      "/images/packaging/thank-you-card.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Warm Ivory", hex: "#ECE6DC" }],
    variants: makeVariants("WB-ETR-IVR", "Warm Ivory", "#ECE6DC", 1499, 1799),
    fabric: "100% Combed Cotton · 240 GSM Heavyweight",
    fit: "Classic Tailored Boxy Fit",
    careInstructions: [
      "Wash cold with light colours",
      "Do not bleach",
      "Iron low on reverse",
    ],
    featured: true,
    bestSeller: true,
    rating: 4.8,
    reviewCount: 39,
    createdAt: "2026-10-10T10:00:00Z",
  },
  {
    id: "wb-monochrome-duo",
    slug: "monochrome-duo-combo-pack",
    name: "MONOCHROME DUO",
    subtitle: "PACK OF 2 · 240 GSM",
    shortDescription:
      "One Untamed Black Tee + One Ridge White Tee in our signature rigid ivory gift box.",
    description:
      "One colour, full impact — doubled. Get both the Jet Black and Optic White WildBeaver heavyweight tees together at a curated bundle price, presented in our debossed ivory rigid box with a boutique carry bag.",
    category: "combos",
    collections: ["combos", "new-arrivals"],
    price: 2699,
    compareAtPrice: 2998,
    images: [
      "/images/products/untamed-black.jpg",
      "/images/products/ridge-white.jpg",
      "/images/packaging/rigid-box.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Black & White", hex: "#141414" }],
    variants: makeVariants("WB-DUO-BW", "Black & White", "#141414", 2699, 2998),
    fabric: "100% Combed Cotton · 240 GSM Heavyweight (x2)",
    fit: "Relaxed Boxy Fit",
    careInstructions: [
      "Wash dark and light tees separately",
      "Cold gentle wash inside-out",
    ],
    featured: false,
    bestSeller: false,
    rating: 4.9,
    reviewCount: 27,
    createdAt: "2026-10-12T10:00:00Z",
  },
  {
    id: "wb-wild-trio",
    slug: "built-wild-trio-combo",
    name: "BUILT WILD TRIO",
    subtitle: "PACK OF 3 · 240 GSM",
    shortDescription:
      "Untamed Black, Ridge White, and Ombre Sand — the complete WildBeaver capsule.",
    description:
      "Elevate your everyday rotation with all three flagship colourways: Jet Black, Optic White, and Desert Sand. Delivered in WildBeaver's rigid collector packaging with a wax-sealed thank you card.",
    category: "combos",
    collections: ["combos"],
    price: 3899,
    compareAtPrice: 4497,
    images: [
      "/images/products/ombre-sand.jpg",
      "/images/products/untamed-black.jpg",
      "/images/products/ridge-white.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Black / White / Sand", hex: "#C8A986" }],
    variants: makeVariants("WB-TRIO-03", "Black / White / Sand", "#C8A986", 3899, 4497),
    fabric: "100% Combed Cotton · 240 GSM Heavyweight (x3)",
    fit: "Relaxed Boxy Fit",
    careInstructions: [
      "Machine wash cold inside-out",
      "Line dry in shade",
    ],
    featured: false,
    bestSeller: false,
    rating: 5.0,
    reviewCount: 19,
    createdAt: "2026-10-15T10:00:00Z",
  },
  {
    id: "wb-alpine-olive",
    slug: "alpine-olive-heavyweight-tee",
    name: "ALPINE OLIVE",
    subtitle: "240 GSM HEAVYWEIGHT",
    shortDescription:
      "Deep forest olive heavyweight tee with subtle woven crest and rugged reinforced collar.",
    description:
      "Inspired by misty trailheads and high-altitude pines. Cut from 240 GSM 100% combed cotton with a dense rib-knit neckline that holds its structure wash after wash.",
    category: "t-shirts",
    collections: ["best-sellers", "new-arrivals"],
    price: 1549,
    compareAtPrice: 1899,
    images: [
      "/images/products/invicto-charcoal.jpg",
      "/images/products/untamed-black.jpg",
      "/images/packaging/woven-tag.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Forest Olive", hex: "#3A4435" }],
    variants: makeVariants("WB-ALP-OLV", "Forest Olive", "#3A4435", 1549, 1899),
    fabric: "100% Combed Cotton · 240 GSM Heavyweight",
    fit: "Relaxed Boxy Fit",
    careInstructions: [
      "Machine wash cold inside-out",
      "Do not bleach",
      "Dry flat in shade",
    ],
    featured: true,
    bestSeller: true,
    rating: 4.8,
    reviewCount: 34,
    createdAt: "2026-10-18T10:00:00Z",
  },
  {
    id: "wb-obsidian-backprint",
    slug: "obsidian-trail-backprint-oversized",
    name: "OBSIDIAN TRAIL",
    subtitle: "260 GSM OVERSIZED",
    shortDescription:
      "Ultra-heavy 260 GSM drop-shoulder tee featuring our signature WildBeaver topo back graphic.",
    description:
      "Engineered for streetwear silhouettes and mountain weekends alike. Our heaviest 260 GSM interlock cotton drapes effortlessly with a crisp, crack-resistant monochrome back print.",
    category: "oversized",
    collections: ["new-arrivals", "best-sellers"],
    price: 1699,
    compareAtPrice: 2099,
    images: [
      "/images/products/untamed-black.jpg",
      "/images/products/invicto-charcoal.jpg",
      "/images/packaging/rigid-box.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Obsidian Black", hex: "#121212" }],
    variants: makeVariants("WB-OBS-TRL", "Obsidian Black", "#121212", 1699, 2099),
    fabric: "100% Combed Cotton · 260 GSM Ultra-Heavy",
    fit: "Oversized Drop-Shoulder",
    careInstructions: [
      "Cold gentle wash inside-out",
      "Steam or iron on reverse only",
    ],
    featured: true,
    bestSeller: false,
    rating: 4.9,
    reviewCount: 28,
    createdAt: "2026-10-20T10:00:00Z",
  },
  {
    id: "wb-dune-stone-oversized",
    slug: "dune-stone-minimal-oversized-tee",
    name: "DUNE STONE",
    subtitle: "240 GSM OVERSIZED",
    shortDescription:
      "Warm stone-beige oversized tee with tonal embroidered WildBeaver wordmark on chest.",
    description:
      "Minimal, earthy, and built to outlast trends. Garment-washed 240 GSM cotton in our signature warm stone hue with tonal chest embroidery and double-needle hem stitching.",
    category: "oversized",
    collections: ["new-arrivals"],
    price: 1599,
    compareAtPrice: 1999,
    images: [
      "/images/products/ombre-sand.jpg",
      "/images/products/ridge-white.jpg",
      "/images/packaging/woven-tag.jpg",
    ],
    sizes: ALL_SIZES,
    colors: [{ name: "Warm Stone", hex: "#D6C8B8" }],
    variants: makeVariants("WB-DUN-STN", "Warm Stone", "#D6C8B8", 1599, 1999),
    fabric: "100% Combed Cotton · 240 GSM Garment-Washed",
    fit: "Oversized Drop-Shoulder",
    careInstructions: [
      "Wash with similar earth tones",
      "Machine wash cold inside-out",
    ],
    featured: false,
    bestSeller: false,
    rating: 4.8,
    reviewCount: 21,
    createdAt: "2026-10-22T10:00:00Z",
  },
];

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

export const SEED_REVIEWS: Review[] = [
  {
    id: "rev-1",
    productId: "wb-untamed-black",
    userName: "Arjun M.",
    rating: 5,
    title: "Heavyweight perfection",
    comment:
      "The 240 GSM fabric feels substantial without feeling hot. The Untamed Beaver print is razor sharp even after multiple washes.",
    verifiedPurchase: true,
    createdAt: "2026-10-20T12:00:00Z",
  },
  {
    id: "rev-2",
    productId: "wb-ridge-white",
    userName: "Eleonora G.",
    rating: 5,
    title: "Obsessed with the woven tag & fit",
    comment:
      "Not see-through at all like most white tees. The collar stays crisp and the ivory packaging box made unboxing feel special.",
    verifiedPurchase: true,
    createdAt: "2026-10-24T15:30:00Z",
  },
  {
    id: "rev-3",
    productId: "wb-invicto-charcoal",
    userName: "Rohan K.",
    rating: 5,
    title: "Best oversized drape I own",
    comment:
      "The drop shoulder on Invicto sits just right. Ordered my usual size L and it has that clean boxy streetwear silhouette.",
    verifiedPurchase: true,
    createdAt: "2026-11-02T09:15:00Z",
  },
];

export const DEFAULT_PRODUCT_CATEGORIES = [
  { slug: "t-shirts", name: "Heavyweight T-Shirts" },
  { slug: "oversized", name: "Oversized Tees" },
  { slug: "combos", name: "Combo Packs" },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  heroVideoMp4: "/videos/hero-video.mp4",
  heroVideoWebm: "/videos/hero-video.webm",
  heroPoster: "/images/hero-poster.jpg",
  heroHeadlineLine1: "BUILT WILD.",
  heroHeadlineLine2: "LIVE FREE.",
  heroSubtitle: "Rugged Outdoor Tees. Untamed Spirit.",
  announcementText: "FREE SHIPPING ON ALL ORDERS IN INDIA",
  productCategories: DEFAULT_PRODUCT_CATEGORIES,
  codEnabled: true,
  freeShippingThreshold: 0,
  flatShippingRate: 0,
};

export const SIZE_CHART = [
  { size: "S", chest: '40"', length: '27.5"', shoulder: '18.5"' },
  { size: "M", chest: '42"', length: '28.5"', shoulder: '19.5"' },
  { size: "L", chest: '44"', length: '29.5"', shoulder: '20.5"' },
  { size: "XL", chest: '46"', length: '30.5"', shoulder: '21.5"' },
  { size: "XXL", chest: '48"', length: '31.5"', shoulder: '22.5"' },
];
