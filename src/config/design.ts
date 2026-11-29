/**
 * STRICT 1:1 REFERENCE DESIGN SYSTEM
 * Extracted directly from the 6 AYAAN reference screenshots.
 * DO NOT alter these colors, typography, or layout tokens for customer-facing pages.
 */
export const DESIGN_TOKENS = {
  colors: {
    bgPrimary: "#F8F5F0",      // Warm alabaster off-white (Header, Best Sellers, Packaging, Community)
    bgSecondary: "#E2D9CE",    // Warm sand-beige (Trust strip, Best Sellers card outer frame)
    bgCardSoft: "#EAE3DA",     // Soft cream-beige (Packaging showcase card outer frame)
    bgWhite: "#FFFFFF",        // Floating header logo pill, secondary hero CTA
    bgDark: "#211A16",         // Deep espresso brown (Announcement bar, Dark Story, Quick Add, Primary CTA, Footer)
    bgDarkHover: "#2F2620",
    textPrimary: "#211A16",    // Primary headings, titles, prices
    textMuted: "#6B5F56",      // Subtitles, descriptions, eyebrows
    textOnDark: "#F8F5F0",     // Headings on dark sections
    textOnDarkMuted: "#B5ACA3",// Body copy & links on dark sections
    textOnDarkSubtle: "#8A8077",// Copyright & placeholders
    accentGold: "#A98B5E",     // Icons & 5-star ratings
    accentGoldLight: "#C4A46E",// Track Order link & footer email
    borderLight: "#E5DDD3",    // Section horizontal hairlines
    borderCard: "#D8CFC4",     // Card & arrow circle borders
    borderDark: "#362D27",     // Footer divider
    borderDarkInput: "#524841",// Newsletter underline
  },
  layout: {
    maxWidth: "1360px",
    announcementHeight: "34px",
    headerHeight: "74px",
    heroHeightDesktop: "620px",
    heroHeightMobile: "520px",
  },
  radii: {
    none: "0px",
    logoCard: "3px",
    imageInner: "6px",
    cardOuter: "10px",
    mediaShowcase: "12px",
    pill: "9999px",
  },
  typography: {
    serif: "var(--font-playfair), Georgia, serif",
    sans: "var(--font-inter), system-ui, -apple-system, sans-serif",
  },
} as const;
