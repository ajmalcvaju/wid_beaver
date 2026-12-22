export const SITE_CONFIG = {
  name: "WILDBEAVER",
  legalName: "WildBeaver Apparel",
  tagline: "Built Wild. Live Free.",
  subtitle: "Rugged Outdoor Tees. Untamed Spirit.",
  description:
    "WildBeaver is a rugged heavyweight T-shirt brand with an untamed outdoor spirit. Bold monochrome chest prints, back graphics, and woven tags crafted to last.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://wildbeaver.in",
  email: "support@wildbeaver.in",
  phone: "+91 98765 43210",
  socials: {
    instagram: "https://instagram.com/wildbeaver.in",
    facebook: "https://facebook.com/wildbeaver.in",
    whatsapp: "https://wa.me/919876543210",
  },
  currency: "INR",
  currencySymbol: "₹",
  freeShippingThreshold: 1499, // Free shipping on orders ₹1,499 & above; ₹50 below ₹1,499
  announcement: {
    text: "FREE SHIPPING ON ORDERS ₹1,499 & ABOVE",
    rightLinkLabel: "TRACK ORDER",
    rightLinkHref: "/track-order",
  },
  heroVideo: {
    mp4Src: "/videos/hero-video.mp4",
    webmSrc: "",
    posterSrc: "/images/hero-poster.jpg",
    headlineLine1: "BUILT WILD.",
    headlineLine2: "LIVE FREE.",
    subtitle: "Rugged Outdoor Tees. Untamed Spirit.",
    primaryCta: { label: "SHOP NOW", href: "/shop" },
    secondaryCta: { label: "EXPLORE COLLECTION", href: "/collections/new-arrivals" },
  },
  navLeft: [
    { label: "HOME", href: "/" },
    { label: "SHOP ALL", href: "/shop" },
  ],
  navRight: [
    { label: "COMPARE", href: "/compare" },
    { label: "ABOUT US", href: "/about" },
    { label: "FAQ", href: "/faq" },
  ],
  trustStrip: [
    {
      icon: "sparkles",
      title: "HEAVYWEIGHT COTTON",
      subtitle: "240 GSM Premium Knit",
    },
    {
      icon: "clock",
      title: "LONG LASTING",
      subtitle: "Pre-Shrunk & Colorfast",
    },
    {
      icon: "leaf",
      title: "PREMIUM MATERIALS",
      subtitle: "100% Combed Cotton",
    },
    {
      icon: "shield",
      title: "CRAFTED WITH CARE",
      subtitle: "High-Density Prints",
    },
    {
      icon: "heart",
      title: "ETHICALLY MADE",
      subtitle: "Conscious Apparel",
    },
  ],
  darkStory: {
    headingLine1: "THE ART OF",
    headingLine2: "RUGGED APPAREL",
    body: "At WildBeaver, every tee is an expression of an untamed outdoor spirit — bold enough for a big chest print, crafted to wear everywhere.",
    ctaLabel: "OUR STORY",
    ctaHref: "/about",
    pillars: [
      {
        icon: "sparkles",
        title: "BOLD GRAPHICS",
        description: "Drawn with rough, wild fur strokes that bring raw attitude to every tee.",
      },
      {
        icon: "award",
        title: "EXPERTLY CRAFTED",
        description: "Screen-printed and finished with woven sleeve tags built with precision.",
      },
      {
        icon: "hourglass",
        title: "MADE TO LAST",
        description: "Heavyweight silhouettes engineered for lasting shape and comfort.",
      },
    ],
  },
  packagingShowcase: {
    watermark: "SHOP BY CATEGORY",
    brandTitle: "T-SHIRT CATEGORIES",
    subtitle: "Heavyweight silhouettes crafted for every fit, mood, and everyday rotation.",
    items: [
      {
        title: "HEAVYWEIGHT TEES",
        badge: "240 GSM",
        description:
          "Structured 240 GSM 100% combed cotton crewnecks with dense ribbed collars and bold monochrome marks.",
        image: "/images/products/untamed-black.jpg",
        href: "/shop/t-shirts",
      },
      {
        title: "OVERSIZED TEES",
        badge: "260 GSM",
        description:
          "Relaxed drop-shoulder 260 GSM silhouettes engineered for effortless modern drape and lasting shape.",
        image: "/images/products/invicto-charcoal.jpg",
        href: "/shop/oversized",
      },
      {
        title: "GRAPHIC & NEW DROPS",
        badge: "LIMITED",
        description:
          "Fresh untamed ridge prints, sun-washed tones, and signature WildBeaver back artwork.",
        image: "/images/products/ombre-sand.jpg",
        href: "/collections/new-arrivals",
      },
      {
        title: "COMBO PACKS",
        badge: "VALUE SETS",
        description:
          "Curated 2-pack and 3-pack monochrome heavyweight bundles built to upgrade your daily rotation.",
        image: "/images/products/ridge-white.jpg",
        href: "/shop/combos",
      },
    ],
  },
  testimonials: [
    {
      id: "t1",
      rating: 5,
      quote:
        "The Untamed Black tee feels indestructible right out of the box. The heavyweight drape and crisp white chest print hold up wash after wash.",
      author: "ARJUN M.",
    },
    {
      id: "t2",
      rating: 5,
      quote:
        "Finally a monochrome T-shirt brand that obsesses over the details — from the woven beaver sleeve tag to the thick ribbed collar.",
      author: "ELEONORA G.",
    },
    {
      id: "t3",
      rating: 5,
      quote:
        "Ordered the Ridge White and Untamed Black combo. The 240 GSM combed cotton sits effortlessly and the packaging feels genuinely premium.",
      author: "ROHAN K.",
    },
  ],
  communityMedia: {
    image: "/images/community-lifestyle.jpg",
    alt: "WildBeaver Untamed Black heavyweight tee worn outdoors at sunrise",
  },
  footer: {
    blurb:
      "Built Wild. Live Free. Discover heavyweight monochrome tees, long lasting premium quality rugged apparel.",
    navInline: [
      { label: "Home", href: "/" },
      { label: "Shop", href: "/shop" },
      { label: "About Us", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
    shopLinks: [
      { label: "All T-Shirts", href: "/shop" },
      { label: "New Arrivals", href: "/collections/new-arrivals" },
      { label: "Combo Packs", href: "/collections/combos" },
    ],
    helpLinks: [
      { label: "Shipping & Delivery", href: "/faq#shipping" },
      { label: "Returns & Refunds", href: "/faq#returns" },
      { label: "FAQs", href: "/faq" },
      { label: "Track Order", href: "/track-order" },
    ],
    aboutLinks: [
      { label: "Our Story", href: "/about" },
      { label: "Fabric & Care", href: "/about#fabric" },
      { label: "Craftsmanship", href: "/about#craftsmanship" },
      { label: "Contact Us", href: "/contact" },
    ],
    newsletterText:
      "Subscribe to get special offers, drops and once-in-a-lifetime deals.",
    copyright: "© 2026 WILDBEAVER APPAREL. ALL RIGHTS RESERVED.",
  },
} as const;
