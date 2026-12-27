"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Star,
  Ruler,
  ShieldCheck,
  Truck,
  X,
  ZoomIn,
  Check,
  Share2,
  Tag,
  ArrowUpRight,
  Sparkles,
  Copy,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { Product, Review, TeeSize } from "@/types/ecommerce";
import { SIZE_CHART } from "@/data/seed";
import { useStore } from "@/context/StoreContext";
import { fetchOrders } from "@/lib/firebase/firestore";
import { formatPrice } from "@/lib/format";
import { ProductCard } from "@/components/products/ProductCard";
import { ProductImageLightbox } from "@/components/products/ProductImageLightbox";
import { PageBannerSlot } from "@/components/banners/PageBannerSlot";
import { subscribeApprovedProductReviews } from "@/lib/firebase/reviews";
import type { ProductReview } from "@/types/review";

const ProductReviewsSection = dynamic(
  () =>
    import("@/components/reviews/ProductReviewsSection").then(
      (mod) => mod.ProductReviewsSection
    ),
  { ssr: false }
);

interface ProductDetailClientProps {
  product: Product;
  reviews?: Review[];
  relatedProducts: Product[];
}

export function ProductDetailClient({
  product: initialProduct,
  relatedProducts: initialRelated,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { addToCart, products, coupons, cartSubtotal, user } = useStore();
  const [hasPreviousOrders, setHasPreviousOrders] = useState(false);

  useEffect(() => {
    if (!user || user.role === "admin") {
      setHasPreviousOrders(false);
      return;
    }
    let active = true;
    fetchOrders(user.uid)
      .then((list) => {
        if (!active) return;
        const priorPurchased = list.some(
          (o) =>
            o.status !== "pending" &&
            o.status !== "cancelled" &&
            o.status !== "payment_failed"
        );
        setHasPreviousOrders(priorPurchased);
      })
      .catch(() => {
        if (active) setHasPreviousOrders(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const product =
    products.find((p) => p.id === initialProduct.id || p.slug === initialProduct.slug) ||
    initialProduct;
  const relatedProducts =
    products.length > 0
      ? products.filter((p) => p.id !== product.id)
      : initialRelated;

  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState<string>(
    product.colors[0]?.name || product.variants[0]?.color || ""
  );

  // Resolve gallery images for the currently selected colour (falls back to product.images)
  const activeImages = (() => {
    const map = product.colorImages;
    if (map && selectedColor) {
      const exact = map[selectedColor];
      if (Array.isArray(exact) && exact.length > 0) return exact;
      const ciMatch = Object.entries(map).find(
        ([k]) => k.toLowerCase() === selectedColor.toLowerCase()
      )?.[1];
      if (Array.isArray(ciMatch) && ciMatch.length > 0) return ciMatch;
    }
    return product.images && product.images.length > 0
      ? product.images
      : ["/images/products/untamed-black.jpg"];
  })();

  const handleSelectColor = (colorName: string) => {
    setSelectedColor(colorName);
    setSelectedImage(0);
  };
  const [selectedSize, setSelectedSize] = useState<TeeSize>(
    product.sizes.includes("L") ? "L" : product.sizes[0] || "L"
  );
  const [quantity, setQuantity] = useState(1);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [liveReviews, setLiveReviews] = useState<ProductReview[]>([]);

  useEffect(() => {
    const unsub = subscribeApprovedProductReviews(product.id, (list) => {
      setLiveReviews(list);
    });
    return () => unsub();
  }, [product.id]);

  const liveReviewCount = liveReviews.length;
  const liveAvgRating =
    liveReviewCount > 0
      ? liveReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
        liveReviewCount
      : 0;
  const [zoomOpen, setZoomOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState("");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showAllOffers, setShowAllOffers] = useState(false);

  const findVariant = (size: TeeSize, colorName: string) =>
    product.variants.find((v) => v.size === size && v.color === colorName) ||
    product.variants.find((v) => v.size === size);

  const activeVariant =
    findVariant(selectedSize, selectedColor) || product.variants[0];
  const currentPrice = activeVariant?.price ?? product.price;
  const inStock = activeVariant ? activeVariant.inventory > 0 : false;
  const discountPct =
    product.compareAtPrice && product.compareAtPrice > currentPrice
      ? Math.round(
          ((product.compareAtPrice - currentPrice) / product.compareAtPrice) *
            100
        )
      : 0;

  // Compute all active, non-expired coupons applicable to THIS product
  const activeCoupons = coupons
    .filter((c) => {
      if (!c.active) return false;
      if (c.expiresAt) {
        const dt = new Date(c.expiresAt);
        if (/^\d{4}-\d{2}-\d{2}$/.test(c.expiresAt)) {
          dt.setHours(23, 59, 59, 999);
        }
        if (dt.getTime() < Date.now()) return false;
      }
      const scope = c.productScope || "all";
      const ids = c.applicableProductIds || [];
      if (scope === "selected" && !ids.includes(product.id)) return false;
      if (scope === "exclude" && ids.includes(product.id)) return false;
      if (c.firstOrderOnly && hasPreviousOrders) return false;
      if (c.repeatCustomersOnly && !hasPreviousOrders) return false;
      return true;
    })
    .map((c) => {
      const minOrder = Number(c.minOrderAmount || 0);
      const eligibleNow = currentPrice >= minOrder;
      const rawDiscount =
        c.type === "percentage"
          ? Math.round((currentPrice * c.value) / 100)
          : Math.min(currentPrice, c.value);
      const discountAmount =
        c.type === "percentage" && c.maxDiscount
          ? Math.min(rawDiscount, c.maxDiscount)
          : rawDiscount;
      const effectivePrice = Math.max(1, currentPrice - discountAmount);
      return {
        ...c,
        minOrder,
        eligibleNow,
        discountAmount,
        effectivePrice,
      };
    })
    .sort((a, b) => {
      if (a.eligibleNow !== b.eligibleNow) return a.eligibleNow ? -1 : 1;
      return b.discountAmount - a.discountAmount;
    });

  const bestCoupon = activeCoupons[0] || null;
  const extraCoupons = activeCoupons.slice(1);
  const bestPrice =
    bestCoupon && bestCoupon.eligibleNow
      ? bestCoupon.effectivePrice
      : currentPrice;

  async function handleShare() {
    if (typeof window === "undefined") return;
    const shareUrl = window.location.href;
    const shareData = {
      title: `WILDBEAVER ${product.name}`,
      text: `${product.name} — ${product.subtitle} (${formatPrice(currentPrice)})`,
      url: shareUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setShareFeedback("Link copied!");
      setTimeout(() => setShareFeedback(""), 2200);
    } catch {
      // ignore user cancel
    }
  }

  async function handleCopyOfferCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      // ignore
    }
  }

  const handleBuyNow = () => {
    addToCart(product, selectedSize, quantity, selectedColor);
    router.push("/checkout");
  };

  return (
    <>
      <PageBannerSlot
        pageType="PRODUCT_DETAILS"
        productId={product.id}
        position="top"
      />
      <div className="w-full bg-[#FFFFFF] py-10 lg:py-14">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="text-[11px] tracking-[0.12em] uppercase text-[#6B5F56] flex items-center gap-2 mb-8"
        >
          <Link href="/" className="hover:text-[#211A16]">
            Home
          </Link>
          <span>/</span>
          <Link href="/shop" className="hover:text-[#211A16]">
            Shop
          </Link>
          <span>/</span>
          <span className="text-[#211A16]">{product.name}</span>
        </nav>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
          {/* Gallery */}
          <div className="lg:col-span-6 space-y-4">
            <div
              onClick={() => setZoomOpen(true)}
              className="relative aspect-[4/5] w-full rounded-[10px] overflow-hidden bg-[#E2D9CE] border border-[#D8CFC4] cursor-zoom-in group"
            >
              <Image
                src={activeImages[selectedImage] || activeImages[0]}
                alt={`${product.name}${selectedColor ? ` (${selectedColor})` : ""} — view ${selectedImage + 1}`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-center transition-transform duration-500 group-hover:scale-105"
              />
              <span className="absolute bottom-3 right-3 bg-[#211A16]/80 text-[#F8F5F0] p-2 rounded-full">
                <ZoomIn className="w-4 h-4" />
              </span>
            </div>

            {activeImages.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {activeImages.map((img, idx) => (
                  <button
                    key={img + idx}
                    type="button"
                    onClick={() => setSelectedImage(idx)}
                    className={`relative aspect-square rounded-[6px] overflow-hidden border-2 cursor-pointer ${
                      selectedImage === idx
                        ? "border-[#211A16]"
                        : "border-transparent opacity-75 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={img}
                      alt={`${product.name} thumbnail ${idx + 1}`}
                      fill
                      sizes="120px"
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Info & Purchase Controls */}
          <div className="lg:col-span-6 flex flex-col">
            <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#A98B5E] font-medium">
              {product.subtitle}
            </p>
            <h1 className="mt-2 font-serif text-[34px] sm:text-[42px] tracking-[0.04em] uppercase text-[#211A16] leading-tight">
              {product.name}
            </h1>

            {/* Dynamic Live Rating from Approved Product Reviews */}
            <a
              href="#product-reviews"
              className="mt-3 inline-flex items-center gap-2 text-[12px] text-[#6B5F56] hover:text-[#211A16] transition-colors"
            >
              <div className="flex items-center gap-0.5 text-[#A98B5E]">
                {Array.from({ length: 5 }).map((_, i) => {
                  const filled = liveReviewCount > 0 && i < Math.round(liveAvgRating);
                  return (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        filled
                          ? "fill-[#A98B5E] text-[#A98B5E]"
                          : "fill-transparent text-[#C8BFB4]"
                      }`}
                    />
                  );
                })}
              </div>
              <span>
                {liveReviewCount > 0
                  ? `${liveAvgRating.toFixed(1)} (${liveReviewCount} ${
                      liveReviewCount === 1 ? "review" : "reviews"
                    })`
                  : "No reviews yet"}
              </span>
            </a>

            {/* Price + Share Row */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="font-serif text-[26px] text-[#211A16] font-semibold">
                  {formatPrice(currentPrice)}
                </span>
                {product.compareAtPrice && (
                  <span className="text-[15px] text-[#8A8077] line-through">
                    {formatPrice(product.compareAtPrice)}
                  </span>
                )}
                {discountPct > 0 && (
                  <span className="bg-[#211A16] text-[#F8F5F0] text-[10px] tracking-[0.12em] uppercase px-2.5 py-1">
                    SAVE {discountPct}%
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Share product"
                title="Share product"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#E5DDD3] bg-[#F8F5F0] text-[#211A16] hover:border-[#211A16] transition-colors cursor-pointer shrink-0"
              >
                <Share2 className="w-4 h-4 stroke-[1.6]" />
                <span className="text-[10.5px] tracking-[0.1em] uppercase font-medium">
                  {shareFeedback || "Share"}
                </span>
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#6B5F56]">
              Inclusive of all taxes ·{" "}
              {product.price >= 1499 ? (
                <span className="text-emerald-700 font-medium">
                  Eligible for FREE express shipping
                </span>
              ) : (
                <span>Free express shipping on orders ₹1,499+</span>
              )}
            </p>

            <p className="mt-5 text-[14px] leading-[1.7] text-[#4A403A]">
              {product.description}
            </p>

            {/* OFFERS Section */}
            <div className="mt-6 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] tracking-[0.14em] uppercase text-[#211A16] font-semibold inline-flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#A98B5E]" />
                  Available Offers
                </p>
                <Link
                  href="/collections/combos"
                  className="inline-flex items-center gap-1 text-[10.5px] tracking-[0.1em] uppercase font-medium text-[#6B5F56] hover:text-[#211A16] transition-colors"
                >
                  Combo Packs
                  <ArrowUpRight className="w-3 h-3 text-[#A98B5E]" />
                </Link>
              </div>

              {bestCoupon ? (
                <div className="rounded-xl border border-[#DFD6CB] bg-[#FFFFFF] overflow-hidden shadow-[0_2px_12px_rgba(33,26,22,0.04)]">
                  {/* Primary / Best Offer */}
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#FAF3E6] border border-[#E7D5B4] flex items-center justify-center shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4 text-[#A98B5E]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-[#211A16] text-[#F8F5F0] text-[9px] font-semibold tracking-[0.12em] uppercase">
                            Best Offer
                          </span>
                          {bestCoupon.eligibleNow ? (
                            <span className="text-[13.5px] font-semibold text-[#211A16]">
                              Get at {formatPrice(bestCoupon.effectivePrice)}
                            </span>
                          ) : (
                            <span className="text-[13.5px] font-semibold text-[#211A16]">
                              {bestCoupon.type === "percentage"
                                ? `Flat ${bestCoupon.value}% OFF`
                                : `Flat ${formatPrice(bestCoupon.value)} OFF`}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#6B5F56]">
                          Use code{" "}
                          <strong className="text-[#211A16] font-semibold">
                            {bestCoupon.code}
                          </strong>{" "}
                          for{" "}
                          {bestCoupon.type === "percentage"
                            ? `${bestCoupon.value}% off`
                            : `${formatPrice(bestCoupon.value)} off`}
                          {bestCoupon.minOrder > 0
                            ? ` on orders above ${formatPrice(bestCoupon.minOrder)}`
                            : " on this tee"}
                          .
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyOfferCode(bestCoupon.code)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-dashed border-[#A98B5E] bg-[#FAF8F5] text-[11px] font-semibold tracking-[0.12em] uppercase text-[#211A16] hover:bg-[#211A16] hover:text-[#F8F5F0] hover:border-[#211A16] transition-all cursor-pointer shrink-0"
                    >
                      {copiedCode === bestCoupon.code ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#A98B5E]" />
                          {bestCoupon.code}
                        </>
                      )}
                    </button>
                  </div>

                  {/* Additional Active Offers (Expandable) */}
                  {extraCoupons.length > 0 && (
                    <div className="border-t border-[#EFE8DF] bg-[#FAF8F5]">
                      <button
                        type="button"
                        onClick={() => setShowAllOffers((v) => !v)}
                        className="w-full px-4 py-2.5 flex items-center justify-between text-[11px] font-medium text-[#5C5148] hover:text-[#211A16] cursor-pointer transition-colors"
                      >
                        <span>
                          +{extraCoupons.length} more{" "}
                          {extraCoupons.length === 1 ? "offer" : "offers"} available at checkout
                        </span>
                        {showAllOffers ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {showAllOffers && (
                        <div className="px-4 pb-3.5 space-y-2">
                          {extraCoupons.map((c) => (
                            <div
                              key={c.code}
                              className="rounded-lg bg-[#FFFFFF] border border-[#E5DDD2] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="text-[11.5px] text-[#4A403A]">
                                <strong className="text-[#211A16]">
                                  {c.type === "percentage"
                                    ? `${c.value}% OFF`
                                    : `${formatPrice(c.value)} OFF`}
                                </strong>
                                {c.minOrder > 0
                                  ? ` · Min order ${formatPrice(c.minOrder)}`
                                  : " · No minimum order"}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyOfferCode(c.code)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-dashed border-[#D8CFC4] bg-[#FAF8F5] text-[10px] font-semibold tracking-[0.1em] uppercase text-[#211A16] hover:border-[#211A16] cursor-pointer"
                              >
                                {copiedCode === c.code ? "Copied ✓" : c.code}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] px-4 py-3 flex items-center justify-between gap-3 text-[12px] text-[#4A403A]">
                  <span>
                    Save more with curated <strong>2-Pack &amp; 3-Pack</strong> heavyweight bundles.
                  </span>
                  <Link
                    href="/collections/combos"
                    className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#211A16] underline underline-offset-4 shrink-0"
                  >
                    Explore
                  </Link>
                </div>
              )}

              <div className="rounded-lg bg-[#EAE3DA]/60 border border-[#E2D9CE] px-3.5 py-2 flex items-center justify-center gap-2 text-[11.5px] text-[#4A403A]">
                <Truck className="w-3.5 h-3.5 text-[#A98B5E] shrink-0" />
                <span>
                  {product.price >= 1499
                    ? "Eligible for FREE Express Shipping · UPI, Cards & Cash on Delivery"
                    : "Free Express Shipping on Orders ₹1,499+ · UPI, Cards & Cash on Delivery"}
                </span>
              </div>
            </div>

            {/* Color Swatch Selector */}
            <div className="mt-6">
              <p className="text-[11px] tracking-[0.13em] uppercase text-[#211A16] font-medium">
                Colour:{" "}
                <span className="text-[#6B5F56] font-normal">
                  {selectedColor || product.colors[0]?.name}
                </span>
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                {product.colors.map((c) => {
                  const isSelected = selectedColor === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      title={c.name}
                      aria-label={`Select colour ${c.name}`}
                      onClick={() => handleSelectColor(c.name)}
                      className={`w-7 h-7 rounded-full p-0.5 inline-flex items-center justify-center transition-all cursor-pointer ${
                        isSelected
                          ? "border-2 border-[#211A16] scale-105"
                          : "border border-[#D8CFC4] hover:border-[#211A16]"
                      }`}
                    >
                      <span
                        className="w-full h-full rounded-full border border-[#D8CFC4]"
                        style={{ backgroundColor: c.hex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Selector with Product Thumbnail on Left */}
            <div className="mt-6 rounded-[10px] border border-[#E5DDD3] bg-[#F8F5F0]/60 p-4">
              <div className="flex items-start gap-3.5 sm:gap-4">
                {/* Left Product Thumbnail */}
                <div className="relative w-[68px] h-[92px] sm:w-[78px] sm:h-[104px] rounded-[6px] overflow-hidden border border-[#D8CFC4] bg-[#E2D9CE] shrink-0">
                  <Image
                    src={activeImages[selectedImage] || activeImages[0]}
                    alt={product.name}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </div>

                {/* Right Price, Best Price, Size Guide & Size Pills */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-serif text-[16px] font-semibold text-[#211A16]">
                        {formatPrice(currentPrice)}
                      </span>
                      {product.compareAtPrice && (
                        <span className="text-[12px] text-[#8A8077] line-through">
                          {formatPrice(product.compareAtPrice)}
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="text-[10.5px] font-semibold text-[#A98B5E] uppercase">
                          {discountPct}% OFF
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSizeChartOpen(true)}
                      className="inline-flex items-center gap-1 text-[10.5px] tracking-[0.1em] uppercase text-[#211A16] underline underline-offset-2 hover:text-[#A98B5E] cursor-pointer shrink-0"
                    >
                      <Ruler className="w-3 h-3" />
                      Size Guide
                    </button>
                  </div>

                  <p className="mt-1 text-[11px] text-[#211A16] flex items-center gap-1 font-medium">
                    <Sparkles className="w-3 h-3 text-[#A98B5E] shrink-0" />
                    Best price {formatPrice(bestPrice)}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {product.sizes.map((size) => {
                      const variant = findVariant(size, selectedColor);
                      const available = (variant?.inventory ?? 0) > 0;
                      return (
                        <button
                          key={size}
                          type="button"
                          disabled={!available}
                          onClick={() => setSelectedSize(size)}
                          className={`min-w-[44px] sm:min-w-[48px] h-10 px-2.5 text-[12px] font-medium tracking-[0.06em] rounded-[4px] border transition-colors cursor-pointer ${
                            selectedSize === size
                              ? "bg-[#211A16] text-[#F8F5F0] border-[#211A16]"
                              : available
                              ? "bg-[#FFFFFF] text-[#211A16] border-[#D8CFC4] hover:border-[#211A16]"
                              : "bg-[#EAE3DA] text-[#A69C92] border-[#E2D9CE] line-through cursor-not-allowed"
                          }`}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <p className="mt-3 pt-2.5 border-t border-[#E5DDD3] text-[11.5px] text-[#6B5F56] flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#A98B5E]" />
                {inStock
                  ? `In stock · SKU: ${activeVariant?.sku}`
                  : "Currently out of stock"}
              </p>
            </div>

            {/* Quantity + CTAs */}
            <div className="mt-7 flex items-center gap-2.5 sm:gap-3">
              <div className="grid grid-cols-3 items-center border border-[#D8CFC4] bg-[#FFFFFF] h-12 w-[104px] sm:w-[120px] shrink-0">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="h-full flex items-center justify-center text-[15px] text-[#211A16] hover:bg-[#F3EFE9] transition-colors cursor-pointer"
                >
                  −
                </button>
                <span className="h-full flex items-center justify-center text-[13px] font-medium text-[#211A16] select-none">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="h-full flex items-center justify-center text-[15px] text-[#211A16] hover:bg-[#F3EFE9] transition-colors cursor-pointer"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={() =>
                  addToCart(product, selectedSize, quantity, selectedColor)
                }
                className="flex-1 min-w-0 h-12 bg-[#211A16] text-[#FFFFFF] text-[11px] tracking-[0.16em] uppercase font-medium hover:bg-[#342A24] active:bg-[#16110E] transition-colors cursor-pointer disabled:opacity-50"
              >
                ADD TO BAG
              </button>
            </div>

            <button
              type="button"
              disabled={!inStock}
              onClick={handleBuyNow}
              className="mt-3 w-full h-12 bg-[#FFFFFF] border border-[#211A16] text-[#211A16] text-[11px] tracking-[0.16em] uppercase font-medium hover:bg-[#211A16] hover:text-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-50"
            >
              BUY IT NOW
            </button>

            {/* Trust badges */}
            <div className="mt-7 pt-6 border-t border-[#E5DDD3] grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12px] text-[#6B5F56]">
              <div className="flex items-center gap-2.5">
                <Truck
                  className={`w-4 h-4 shrink-0 ${
                    product.price >= 1499 || cartSubtotal + product.price >= 1499
                      ? "text-emerald-700"
                      : "text-[#A98B5E]"
                  }`}
                />
                {product.price >= 1499 ? (
                  <span className="text-emerald-700 font-medium">
                    Eligible for FREE express shipping across India
                  </span>
                ) : cartSubtotal + product.price >= 1499 ? (
                  <span className="text-emerald-700 font-medium">
                    Adding this unlocks FREE express shipping!
                  </span>
                ) : (
                  <span>
                    Free express shipping on orders ₹1,499+ (add{" "}
                    <strong className="text-[#211A16]">
                      {formatPrice(1499 - (cartSubtotal + product.price))}
                    </strong>{" "}
                    more)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#A98B5E] shrink-0" />
                <span>3-day hassle-free size exchange</span>
              </div>
            </div>

            {/* Fabric & Care Specs */}
            <div className="mt-6 pt-6 border-t border-[#E5DDD3] space-y-3 text-[13px]">
              <div className="flex justify-between gap-4">
                <span className="text-[#6B5F56] uppercase text-[11px] tracking-[0.1em]">
                  Fabric
                </span>
                <span className="text-[#211A16] text-right">{product.fabric}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#6B5F56] uppercase text-[11px] tracking-[0.1em]">
                  Fit
                </span>
                <span className="text-[#211A16] text-right">{product.fit}</span>
              </div>
              <div className="pt-2">
                <p className="text-[#6B5F56] uppercase text-[11px] tracking-[0.1em] mb-1.5">
                  Care Instructions
                </p>
                <ul className="list-disc pl-5 text-[12.5px] text-[#4A403A] space-y-1">
                  {product.careInstructions.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Verified Purchase Reviews & Ratings System */}
        <div id="product-reviews" className="scroll-mt-24">
          <ProductReviewsSection product={product} />
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-20 pt-14 border-t border-[#E5DDD3]">
            <h2 className="font-serif text-[26px] uppercase tracking-[0.04em] text-[#211A16]">
              YOU MAY ALSO LIKE
            </h2>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5">
              {relatedProducts.slice(0, 4).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Size Chart Modal */}
      {sizeChartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#211A16]/60"
            onClick={() => setSizeChartOpen(false)}
          />
          <div className="relative w-full max-w-[520px] bg-[#F8F5F0] border border-[#D8CFC4] rounded-[10px] p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5DDD3]">
              <h3 className="font-serif text-[20px] uppercase tracking-[0.06em] text-[#211A16]">
                WILDBEAVER SIZE CHART
              </h3>
              <button
                type="button"
                onClick={() => setSizeChartOpen(false)}
                className="text-[#211A16] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="mt-3 text-[12px] text-[#6B5F56]">
              Measurements in inches. Pre-shrunk heavyweight boxy fit.
            </p>
            <table className="mt-4 w-full text-left text-[12.5px] border-collapse">
              <thead>
                <tr className="border-b border-[#D8CFC4] text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56]">
                  <th className="py-2.5">Size</th>
                  <th className="py-2.5">Chest</th>
                  <th className="py-2.5">Length</th>
                  <th className="py-2.5">Shoulder</th>
                </tr>
              </thead>
              <tbody>
                {SIZE_CHART.map((row) => (
                  <tr
                    key={row.size}
                    className="border-b border-[#EAE2D8] text-[#211A16]"
                  >
                    <td className="py-2.5 font-semibold">{row.size}</td>
                    <td className="py-2.5">{row.chest}</td>
                    <td className="py-2.5">{row.length}</td>
                    <td className="py-2.5">{row.shoulder}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox Zoom Modal */}
      {zoomOpen && (
        <ProductImageLightbox
          images={activeImages}
          activeIndex={selectedImage}
          productName={product.name}
          onChangeIndex={setSelectedImage}
          onClose={() => setZoomOpen(false)}
        />
      )}
      </div>
      <PageBannerSlot
        pageType="PRODUCT_DETAILS"
        productId={product.id}
        position="middle"
      />
      <PageBannerSlot
        pageType="PRODUCT_DETAILS"
        productId={product.id}
        position="bottom"
      />
    </>
  );
}
