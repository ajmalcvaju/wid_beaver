"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Star,
  BadgeCheck,
  ThumbsUp,
  Lock,
  Clock,
  CheckCircle2,
  Play,
  Store,
} from "lucide-react";
import type { Product } from "@/types/ecommerce";
import {
  DEFAULT_REVIEW_SETTINGS,
  type ProductReview,
  type ReviewEligibilityResult,
  type ReviewSettings,
} from "@/types/review";
import { useStore } from "@/context/StoreContext";
import {
  checkReviewEligibility,
  editMyReview,
  subscribeApprovedProductReviews,
  subscribeReviewSettings,
  submitVerifiedReview,
  toggleHelpfulVote,
} from "@/lib/firebase/reviews";
import { computeRatingSummary } from "@/lib/reviews/validation";
import { getOptimizedCloudinaryImageUrl } from "@/lib/cloudinary/upload";
import { ReviewForm } from "./ReviewForm";
import { ReviewMediaGallery } from "./ReviewMediaGallery";

interface ProductReviewsSectionProps {
  product: Product;
}

const REVIEWS_PER_PAGE = 5;

export function ProductReviewsSection({ product }: ProductReviewsSectionProps) {
  const { user } = useStore();

  const [settings, setSettings] = useState<ReviewSettings>(
    DEFAULT_REVIEW_SETTINGS
  );
  const [approvedReviews, setApprovedReviews] = useState<ProductReview[]>([]);
  const [eligibility, setEligibility] = useState<ReviewEligibilityResult | null>(
    null
  );
  const [showForm, setShowForm] = useState(false);
  const [editingExisting, setEditingExisting] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");

  const [sortBy, setSortBy] = useState<
    "recent" | "highest" | "lowest" | "helpful"
  >("recent");
  const [starFilter, setStarFilter] = useState<number | "ALL">("ALL");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const unsubSettings = subscribeReviewSettings(setSettings);
    const unsubReviews = subscribeApprovedProductReviews(
      product.id,
      setApprovedReviews
    );
    return () => {
      unsubSettings();
      unsubReviews();
    };
  }, [product.id]);

  useEffect(() => {
    let active = true;
    checkReviewEligibility(product.id, user, settings).then((res) => {
      if (active) setEligibility(res);
    });
    return () => {
      active = false;
    };
  }, [product.id, user, settings, approvedReviews.length]);

  const summary = useMemo(
    () => computeRatingSummary(approvedReviews),
    [approvedReviews]
  );

  const displayedReviews = useMemo(() => {
    let list = [...approvedReviews];
    if (starFilter !== "ALL") {
      list = list.filter((r) => Math.round(r.rating) === starFilter);
    }
    if (sortBy === "recent") {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else if (sortBy === "highest") {
      list.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === "lowest") {
      list.sort((a, b) => a.rating - b.rating);
    } else if (sortBy === "helpful") {
      list.sort((a, b) => (b.helpfulCount || 0) - (a.helpfulCount || 0));
    }
    return list;
  }, [approvedReviews, starFilter, sortBy]);

  const totalPages = Math.max(
    1,
    Math.ceil(displayedReviews.length / REVIEWS_PER_PAGE)
  );
  const paginated = displayedReviews.slice(
    (page - 1) * REVIEWS_PER_PAGE,
    page * REVIEWS_PER_PAGE
  );

  if (!settings.enableReviews) return null;

  async function handleNewSubmit(payload: {
    rating: number;
    reviewTitle: string;
    reviewText: string;
    images: ProductReview["images"];
    videos: ProductReview["videos"];
  }) {
    if (!user) return;
    const saved = await submitVerifiedReview({
      productId: product.id,
      productName: product.name,
      productImage: product.images[0] || "",
      rating: payload.rating,
      reviewTitle: payload.reviewTitle,
      reviewText: payload.reviewText,
      images: payload.images,
      videos: payload.videos,
      user,
      settings,
    });
    setShowForm(false);
    setStatusNotice(
      saved.status === "approved"
        ? "Thank you! Your verified review has been published."
        : "Thank you! Your verified review has been submitted and is pending store approval."
    );
    const updatedElig = await checkReviewEligibility(product.id, user, settings);
    setEligibility(updatedElig);
  }

  async function handleEditSubmit(payload: {
    rating: number;
    reviewTitle: string;
    reviewText: string;
    images: ProductReview["images"];
    videos: ProductReview["videos"];
  }) {
    if (!user || !eligibility?.existingReview) return;
    await editMyReview({
      reviewId: eligibility.existingReview.id,
      rating: payload.rating,
      reviewTitle: payload.reviewTitle,
      reviewText: payload.reviewText,
      images: payload.images,
      videos: payload.videos,
      user,
      settings,
    });
    setEditingExisting(false);
    setStatusNotice("Your review has been updated.");
    const updatedElig = await checkReviewEligibility(product.id, user, settings);
    setEligibility(updatedElig);
  }

  return (
    <section
      id="reviews"
      aria-labelledby="reviews-heading"
      className="mt-20 pt-14 border-t border-[#E5DDD3] space-y-8"
    >
      {/* Heading & Summary Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Average Rating */}
        <div className="lg:col-span-4 space-y-3">
          <h2
            id="reviews-heading"
            className="font-serif text-[26px] sm:text-[30px] uppercase tracking-[0.04em] text-[#211A16]"
          >
            REVIEWS &amp; RATINGS
          </h2>
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-[44px] leading-none text-[#211A16]">
              {summary.totalApproved > 0 ? summary.averageRating.toFixed(1) : "—"}
            </span>
            <div>
              <div className="flex items-center gap-0.5 text-[#A98B5E]">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`w-4 h-4 ${
                      s <= Math.round(summary.averageRating)
                        ? "fill-[#A98B5E] text-[#A98B5E]"
                        : "text-[#D8CFC4]"
                    }`}
                  />
                ))}
              </div>
              <p className="mt-1 text-[12px] text-[#6B5F56]">
                Based on {summary.totalApproved} verified{" "}
                {summary.totalApproved === 1 ? "review" : "reviews"}
              </p>
            </div>
          </div>
        </div>

        {/* Center: 5-Star Distribution Bars */}
        <div className="lg:col-span-4 space-y-2">
          {([5, 4, 3, 2, 1] as const).map((star) => {
            const count = summary.distribution[star];
            const pct =
              summary.totalApproved > 0
                ? Math.round((count / summary.totalApproved) * 100)
                : 0;
            return (
              <button
                key={star}
                type="button"
                onClick={() => {
                  setStarFilter((prev) => (prev === star ? "ALL" : star));
                  setPage(1);
                }}
                className={`w-full flex items-center gap-2.5 text-[12px] cursor-pointer hover:opacity-80 ${
                  starFilter === star ? "font-semibold text-[#211A16]" : "text-[#6B5F56]"
                }`}
              >
                <span className="w-8 text-left">{star} ★</span>
                <div className="flex-1 h-2 rounded-full bg-[#EAE3DA] overflow-hidden">
                  <div
                    className="h-full bg-[#A98B5E] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-8 text-right text-[11px]">{count}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Eligibility & Write a Review CTA */}
        <div className="lg:col-span-4 rounded-[10px] bg-[#F8F5F0] border border-[#E5DDD3] p-5 space-y-3">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#6B5F56] font-semibold">
            VERIFIED BUYER REVIEWS
          </p>

          {!eligibility ? (
            <p className="text-[12.5px] text-[#6B5F56]">
              Checking purchase eligibility...
            </p>
          ) : eligibility.code === "login_required" ? (
            <>
              <p className="text-[12.5px] text-[#4A403A]">
                Sign in to verify your purchase and share a review with photos or video.
              </p>
              <Link
                href="/account"
                className="inline-flex items-center gap-2 bg-[#211A16] text-[#FFFFFF] text-[10.5px] tracking-[0.15em] uppercase px-6 py-3 hover:bg-[#342A24]"
              >
                <Lock className="w-3.5 h-3.5" />
                SIGN IN TO REVIEW
              </Link>
            </>
          ) : eligibility.code === "not_purchased" ? (
            <p className="text-[12.5px] text-[#4A403A]">
              Reviews are restricted to verified buyers who have purchased and received{" "}
              <strong>{product.name}</strong>.
            </p>
          ) : eligibility.code === "order_not_delivered" ? (
            <p className="text-[12.5px] text-[#4A403A] flex items-start gap-2">
              <Clock className="w-4 h-4 text-[#A98B5E] shrink-0 mt-0.5" />
              <span>
                Your order for <strong>{product.name}</strong> is not delivered yet. You can submit your review once it arrives!
              </span>
            </p>
          ) : eligibility.code === "already_submitted" ? (
            <div className="space-y-2.5">
              <p className="text-[12.5px] text-[#211A16] flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                You already reviewed this product (Status:{" "}
                <span className="uppercase text-[11px]">
                  {eligibility.existingReview?.status}
                </span>
                )
              </p>
              {settings.allowCustomerEdit && eligibility.existingReview && (
                <button
                  type="button"
                  onClick={() => setEditingExisting((v) => !v)}
                  className="border border-[#211A16] px-5 py-2 text-[10.5px] tracking-[0.14em] uppercase text-[#211A16] hover:bg-[#211A16] hover:text-white transition-colors cursor-pointer"
                >
                  {editingExisting ? "CLOSE EDITOR" : "EDIT YOUR REVIEW"}
                </button>
              )}
            </div>
          ) : eligibility.code === "eligible" ? (
            <div className="space-y-2.5">
              <p className="text-[12.5px] text-[#211A16] flex items-center gap-1.5">
                <BadgeCheck className="w-4 h-4 text-[#A98B5E]" />
                {eligibility.message}
              </p>
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="bg-[#211A16] text-[#FFFFFF] text-[10.5px] tracking-[0.15em] uppercase px-6 py-3 hover:bg-[#342A24] transition-colors cursor-pointer"
              >
                {showForm ? "CLOSE FORM" : "WRITE A REVIEW"}
              </button>
            </div>
          ) : (
            <p className="text-[12.5px] text-[#6B5F56]">{eligibility.message}</p>
          )}
        </div>
      </div>

      {statusNotice && (
        <div className="p-4 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[13px] text-emerald-800">
          {statusNotice}
        </div>
      )}

      {/* New Review Submission Form */}
      {showForm && eligibility?.eligible && (
        <ReviewForm
          productId={product.id}
          settings={settings}
          onCancel={() => setShowForm(false)}
          onSubmit={handleNewSubmit}
        />
      )}

      {/* Edit Existing Review Form */}
      {editingExisting && eligibility?.existingReview && settings.allowCustomerEdit && (
        <ReviewForm
          productId={product.id}
          settings={settings}
          existingReview={eligibility.existingReview}
          onCancel={() => setEditingExisting(false)}
          onSubmit={handleEditSubmit}
        />
      )}

      {/* Approved Customer Image & Video Galleries */}
      <ReviewMediaGallery reviews={approvedReviews} />

      {/* Sort & Star Filter Bar */}
      {approvedReviews.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5DDD3]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", 5, 4, 3, 2, 1] as const).map((star) => (
              <button
                key={String(star)}
                type="button"
                onClick={() => {
                  setStarFilter(star);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-[11px] uppercase tracking-[0.1em] border cursor-pointer transition-colors ${
                  starFilter === star
                    ? "bg-[#211A16] text-[#FFFFFF] border-[#211A16]"
                    : "bg-[#FFFFFF] text-[#211A16] border-[#D8CFC4] hover:border-[#211A16]"
                }`}
              >
                {star === "ALL" ? "All Ratings" : `${star} ★`}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort reviews"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-1.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[11px] uppercase tracking-[0.1em] text-[#211A16]"
          >
            <option value="recent">Most Recent</option>
            <option value="highest">Highest Rating</option>
            <option value="lowest">Lowest Rating</option>
            <option value="helpful">Most Helpful</option>
          </select>
        </div>
      )}

      {/* Approved Review Cards */}
      {paginated.length === 0 ? (
        <div className="py-10 text-center rounded-[10px] bg-[#F8F5F0] border border-[#EAE2D8]">
          <p className="font-serif text-[18px] text-[#211A16]">
            {approvedReviews.length === 0
              ? `No verified reviews for ${product.name} yet`
              : "No reviews match this rating filter"}
          </p>
          <p className="mt-1 text-[12.5px] text-[#6B5F56]">
            Verified buyers can share their experience once their order is delivered.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {paginated.map((rev) => {
            const voted = Boolean(
              user && rev.helpfulUserIds?.includes(user.uid)
            );
            return (
              <article
                key={rev.id}
                className="rounded-[10px] bg-[#F8F5F0] border border-[#E5DDD3] p-5 sm:p-6 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {rev.customerPhotoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rev.customerPhotoUrl}
                        alt={rev.customerName}
                        className="w-9 h-9 rounded-full object-cover border border-[#D8CFC4]"
                      />
                    ) : (
                      <span className="w-9 h-9 rounded-full bg-[#211A16] text-[#F8F5F0] text-[12px] font-semibold flex items-center justify-center uppercase">
                        {rev.customerName.slice(0, 2)}
                      </span>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-[#211A16]">
                          {rev.customerName}
                        </span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EAE3DA] text-[#211A16] text-[10px] tracking-[0.06em] uppercase font-medium">
                            <BadgeCheck className="w-3 h-3 text-[#A98B5E]" />
                            Verified Purchase
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B5F56]">
                        {new Date(rev.createdAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 text-[#A98B5E]">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating
                            ? "fill-[#A98B5E] text-[#A98B5E]"
                            : "text-[#D8CFC4]"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {rev.reviewTitle && (
                  <h3 className="font-serif text-[17px] text-[#211A16]">
                    {rev.reviewTitle}
                  </h3>
                )}

                {rev.reviewText && (
                  <p className="text-[13.5px] leading-[1.7] text-[#4A403A]">
                    {rev.reviewText}
                  </p>
                )}

                {/* Attached Images & Videos */}
                {((rev.images?.length || 0) > 0 ||
                  (rev.videos?.length || 0) > 0) && (
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {rev.images?.map((img, i) => (
                      <a
                        key={img.publicId + i}
                        href={img.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-16 h-16 rounded-[6px] overflow-hidden border border-[#D8CFC4] block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getOptimizedCloudinaryImageUrl(img.url, 200)}
                          alt={img.fileName}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                    {rev.videos?.map((vid, i) => (
                      <div
                        key={vid.publicId + i}
                        className="relative w-28 h-16 rounded-[6px] overflow-hidden border border-[#D8CFC4] bg-black"
                      >
                        <video
                          src={vid.url}
                          controls
                          className="w-full h-full object-cover"
                        />
                        <span className="pointer-events-none absolute top-1 left-1 bg-black/60 text-white rounded px-1 py-0.5 text-[9px] flex items-center gap-0.5">
                          <Play className="w-2.5 h-2.5 fill-current" /> Video
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Store Admin Response */}
                {rev.adminResponse?.text && (
                  <div className="mt-3 ml-2 sm:ml-6 p-4 rounded-[8px] bg-[#EAE3DA]/80 border-l-2 border-[#A98B5E]">
                    <p className="text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#211A16] flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-[#A98B5E]" />
                      Response from Store
                    </p>
                    <p className="mt-1.5 text-[12.5px] leading-[1.6] text-[#4A403A]">
                      {rev.adminResponse.text}
                    </p>
                  </div>
                )}

                {/* Helpful Button */}
                <div className="pt-2 flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => toggleHelpfulVote(rev.id, user).catch(() => {})}
                    className={`inline-flex items-center gap-1.5 text-[11px] px-3 py-1 rounded-full border cursor-pointer transition-colors ${
                      voted
                        ? "bg-[#211A16] text-white border-[#211A16]"
                        : "bg-white text-[#6B5F56] border-[#D8CFC4] hover:border-[#211A16]"
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    Helpful ({rev.helpfulCount || 0})
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          {Array.from({ length: totalPages }).map((_, idx) => {
            const p = idx + 1;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={`w-8 h-8 text-[12px] border cursor-pointer ${
                  page === p
                    ? "bg-[#211A16] text-white border-[#211A16]"
                    : "bg-white text-[#211A16] border-[#D8CFC4]"
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
