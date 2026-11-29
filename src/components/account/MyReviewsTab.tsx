"use client";

import React, { useEffect, useState } from "react";
import { Star, Pencil, Trash2, BadgeCheck, Store } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  DEFAULT_REVIEW_SETTINGS,
  type ProductReview,
  type ReviewSettings,
  type ReviewStatus,
} from "@/types/review";
import {
  deleteMyReview,
  editMyReview,
  fetchCustomerReviews,
  subscribeReviewSettings,
} from "@/lib/firebase/reviews";
import { ReviewForm } from "@/components/reviews/ReviewForm";

const STATUS_LABELS: Record<ReviewStatus, { label: string; style: string }> = {
  pending: {
    label: "Pending Approval",
    style: "bg-amber-50 text-amber-800 border-amber-200",
  },
  approved: {
    label: "Approved / Published",
    style: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  rejected: {
    label: "Rejected",
    style: "bg-red-50 text-red-700 border-red-200",
  },
  hidden: {
    label: "Hidden",
    style: "bg-neutral-100 text-neutral-600 border-neutral-200",
  },
};

export function MyReviewsTab() {
  const { user } = useStore();
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [settings, setSettings] = useState<ReviewSettings>(
    DEFAULT_REVIEW_SETTINGS
  );
  const [editing, setEditing] = useState<ProductReview | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const unsub = subscribeReviewSettings(setSettings);
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchCustomerReviews(user.uid).then(setReviews);
  }, [user]);

  if (!user) return null;

  async function handleSaveEdit(payload: {
    rating: number;
    reviewTitle: string;
    reviewText: string;
    images: ProductReview["images"];
    videos: ProductReview["videos"];
  }) {
    if (!editing || !user) return;
    const updated = await editMyReview({
      reviewId: editing.id,
      rating: payload.rating,
      reviewTitle: payload.reviewTitle,
      reviewText: payload.reviewText,
      images: payload.images,
      videos: payload.videos,
      user,
      settings,
    });
    setReviews((prev) =>
      prev.map((r) => (r.id === updated.id ? updated : r))
    );
    setEditing(null);
    setNotice("Review updated successfully.");
  }

  async function handleDelete(reviewId: string) {
    if (!user) return;
    await deleteMyReview(reviewId, user, settings);
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    setNotice("Review deleted.");
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-[22px] uppercase tracking-[0.04em] text-[#211A16] flex items-center gap-2">
          <Star className="w-5 h-5 text-[#A98B5E]" />
          MY REVIEWS ({reviews.length})
        </h2>
      </div>

      {notice && (
        <p className="p-3 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[12.5px] text-emerald-800">
          {notice}
        </p>
      )}

      {editing && (
        <ReviewForm
          productId={editing.productId}
          settings={settings}
          existingReview={editing}
          onCancel={() => setEditing(null)}
          onSubmit={handleSaveEdit}
        />
      )}

      {reviews.length === 0 ? (
        <p className="text-[13px] text-[#6B5F56]">
          You haven&apos;t submitted any product reviews yet. Once your orders are delivered, you can review them on the product page.
        </p>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => {
            const st = STATUS_LABELS[rev.status];
            return (
              <article
                key={rev.id}
                className="rounded-[10px] bg-[#EAE3DA]/70 border border-[#D8CFC4] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {rev.productImage && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rev.productImage}
                        alt={rev.productName}
                        className="w-14 h-16 rounded-[6px] object-cover bg-[#D8CFC4] shrink-0"
                      />
                    )}
                    <div>
                      <h3 className="font-serif text-[16px] uppercase text-[#211A16]">
                        {rev.productName}
                      </h3>
                      <div className="mt-1 flex items-center gap-1 text-[#A98B5E]">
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
                        {rev.verifiedPurchase && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] text-[#6B5F56] uppercase">
                            <BadgeCheck className="w-3 h-3 text-[#A98B5E]" />
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B5F56]">
                        Submitted{" "}
                        {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full border text-[10px] uppercase tracking-wider font-semibold ${st.style}`}
                    >
                      {st.label}
                    </span>
                    {settings.allowCustomerEdit && (
                      <button
                        type="button"
                        onClick={() => setEditing(rev)}
                        aria-label="Edit review"
                        className="p-1.5 rounded bg-white border border-[#D8CFC4] text-[#211A16] hover:border-[#211A16] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {settings.allowCustomerDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(rev.id)}
                        aria-label="Delete review"
                        className="p-1.5 rounded bg-white border border-[#D8CFC4] text-red-700 hover:border-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {rev.reviewTitle && (
                  <p className="font-serif text-[15px] text-[#211A16]">
                    {rev.reviewTitle}
                  </p>
                )}
                {rev.reviewText && (
                  <p className="text-[13px] text-[#4A403A] leading-[1.65]">
                    {rev.reviewText}
                  </p>
                )}

                {((rev.images?.length || 0) > 0 ||
                  (rev.videos?.length || 0) > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {rev.images?.map((img, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={img.publicId + i}
                        src={img.url}
                        alt={img.fileName}
                        className="w-14 h-14 rounded object-cover border border-[#D8CFC4]"
                      />
                    ))}
                    {rev.videos?.map((vid, i) => (
                      <video
                        key={vid.publicId + i}
                        src={vid.url}
                        controls
                        className="w-28 h-14 rounded object-cover border border-[#D8CFC4] bg-black"
                      />
                    ))}
                  </div>
                )}

                {rev.adminResponse?.text && (
                  <div className="p-3.5 rounded-[6px] bg-[#F8F5F0] border-l-2 border-[#A98B5E]">
                    <p className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#211A16] flex items-center gap-1">
                      <Store className="w-3 h-3 text-[#A98B5E]" />
                      Response from Store
                    </p>
                    <p className="mt-1 text-[12px] text-[#4A403A]">
                      {rev.adminResponse.text}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
