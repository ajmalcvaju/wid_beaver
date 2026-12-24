"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Star,
  Search,
  Eye,
  Check,
  XCircle,
  EyeOff,
  Trash2,
  BadgeCheck,
  Image as ImageIcon,
  Video,
  MessageSquare,
  X,
  Pencil,
  Sparkles,
} from "lucide-react";
import type { ProductReview, ReviewStatus } from "@/types/review";
import {
  adminModerateReview,
  subscribeAllProductReviews,
} from "@/lib/firebase/reviews";
import { computeReviewDashboardStats } from "@/lib/reviews/validation";

interface ProductReviewsPanelProps {
  adminId: string;
  onNotify: (msg: string) => void;
}

const STATUS_STYLE: Record<ReviewStatus, string> = {
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
  hidden: "bg-neutral-100 text-neutral-600 border-neutral-200",
};

const PAGE_SIZE = 8;

export function ProductReviewsPanel({
  adminId,
  onNotify,
}: ProductReviewsPanelProps) {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | "ALL">("ALL");
  const [ratingFilter, setRatingFilter] = useState<number | "ALL">("ALL");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [withImagesOnly, setWithImagesOnly] = useState(false);
  const [withVideosOnly, setWithVideosOnly] = useState(false);
  const [communityOnly, setCommunityOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"recent" | "highest" | "lowest">(
    "recent"
  );
  const [page, setPage] = useState(1);

  // Detail modal state
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [editRating, setEditRating] = useState(5);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAllProductReviews(setReviews);
    return () => unsub();
  }, []);

  const stats = useMemo(() => computeReviewDashboardStats(reviews), [reviews]);
  const communityCount = useMemo(
    () =>
      reviews.filter((r) => r.status === "approved" && r.featuredInCommunity)
        .length,
    [reviews]
  );

  const selectedReview = useMemo(
    () => reviews.find((r) => r.id === selectedReviewId) || null,
    [reviews, selectedReviewId]
  );

  const filtered = useMemo(() => {
    let list = [...reviews];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.customerName.toLowerCase().includes(q) ||
          r.productName.toLowerCase().includes(q) ||
          (r.reviewTitle || "").toLowerCase().includes(q)
      );
    }
    if (statusFilter !== "ALL") {
      list = list.filter((r) => r.status === statusFilter);
    }
    if (ratingFilter !== "ALL") {
      list = list.filter((r) => Math.round(r.rating) === ratingFilter);
    }
    if (verifiedOnly) {
      list = list.filter((r) => r.verifiedPurchase);
    }
    if (withImagesOnly) {
      list = list.filter((r) => (r.images?.length || 0) > 0);
    }
    if (withVideosOnly) {
      list = list.filter((r) => (r.videos?.length || 0) > 0);
    }
    if (communityOnly) {
      list = list.filter((r) => Boolean(r.featuredInCommunity));
    }

    if (sortBy === "recent") {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else if (sortBy === "highest") {
      list.sort((a, b) => b.rating - a.rating);
    } else {
      list.sort((a, b) => a.rating - b.rating);
    }

    return list;
  }, [
    reviews,
    search,
    statusFilter,
    ratingFilter,
    verifiedOnly,
    withImagesOnly,
    withVideosOnly,
    communityOnly,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function openDetail(rev: ProductReview) {
    setSelectedReviewId(rev.id);
    setReplyText(rev.adminResponse?.text || "");
    setEditMode(false);
    setEditRating(rev.rating);
    setEditTitle(rev.reviewTitle || "");
    setEditBody(rev.reviewText || "");
  }

  async function handleAction(
    reviewId: string,
    action: "approve" | "reject" | "hide"
  ) {
    await adminModerateReview({ reviewId, action, adminId });
    onNotify(`Review marked as ${action === "approve" ? "approved" : action === "reject" ? "rejected" : "hidden"}`);
  }

  async function handleToggleCommunity(rev: ProductReview) {
    const nextFeatured = !rev.featuredInCommunity;
    await adminModerateReview({
      reviewId: rev.id,
      action: "toggleCommunity",
      featuredInCommunity: nextFeatured,
      adminId,
    });
    onNotify(
      nextFeatured
        ? "Added to Our Community on Homepage (and approved)"
        : "Removed from Our Community on Homepage"
    );
  }

  async function handleDeleteConfirmed(reviewId: string) {
    await adminModerateReview({ reviewId, action: "delete", adminId });
    setConfirmDeleteId(null);
    if (selectedReviewId === reviewId) setSelectedReviewId(null);
    onNotify("Review and associated Cloudinary media deleted");
  }

  async function handleSaveReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedReview || !replyText.trim()) return;
    await adminModerateReview({
      reviewId: selectedReview.id,
      action: "reply",
      responseText: replyText.trim(),
      adminId,
    });
    onNotify("Store response saved");
  }

  async function handleDeleteReply() {
    if (!selectedReview) return;
    if (!window.confirm("Are you sure you want to delete this store response?")) {
      return;
    }
    await adminModerateReview({
      reviewId: selectedReview.id,
      action: "deleteReply",
      adminId,
    });
    setReplyText("");
    onNotify("Store response removed");
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedReview) return;
    await adminModerateReview({
      reviewId: selectedReview.id,
      action: "edit",
      rating: editRating,
      reviewTitle: editTitle,
      reviewText: editBody,
      adminId,
    });
    setEditMode(false);
    onNotify("Review content updated");
  }

  return (
    <div className="space-y-5">
      {/* 7 Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: "Total", value: stats.total },
          { label: "Approved", value: stats.approved },
          { label: "Pending", value: stats.pending },
          { label: "Rejected", value: stats.rejected },
          {
            label: "Avg Rating",
            value: stats.approved > 0 ? `${stats.averageRating} ★` : "—",
          },
          { label: "With Images", value: stats.withImages },
          { label: "With Videos", value: stats.withVideos },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white rounded-xl border border-neutral-200 p-4"
          >
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">
              {s.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-neutral-900">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-xl border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by customer name, product name, or title..."
              className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ReviewStatus | "ALL");
              setPage(1);
            }}
            className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="hidden">Hidden</option>
          </select>

          <select
            aria-label="Filter by rating"
            value={String(ratingFilter)}
            onChange={(e) => {
              setRatingFilter(
                e.target.value === "ALL" ? "ALL" : Number(e.target.value)
              );
              setPage(1);
            }}
            className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
          >
            <option value="ALL">All Ratings</option>
            {[5, 4, 3, 2, 1].map((r) => (
              <option key={r} value={r}>
                {r} Stars
              </option>
            ))}
          </select>

          <select
            aria-label="Sort reviews"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="highest">Sort: Highest Rating</option>
            <option value="lowest">Sort: Lowest Rating</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-700">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
              className="accent-[#211A16]"
            />
            Verified Purchase Only
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={withImagesOnly}
              onChange={(e) => setWithImagesOnly(e.target.checked)}
              className="accent-[#211A16]"
            />
            With Images
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={withVideosOnly}
              onChange={(e) => setWithVideosOnly(e.target.checked)}
              className="accent-[#211A16]"
            />
            With Videos
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#8F7040] font-medium">
            <input
              type="checkbox"
              checked={communityOnly}
              onChange={(e) => {
                setCommunityOnly(e.target.checked);
                setPage(1);
              }}
              className="accent-[#A98B5E]"
            />
            Our Community ({communityCount})
          </label>
        </div>
      </div>

      {/* Reviews Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        {paginated.length === 0 ? (
          <div className="py-16 text-center px-6">
            <Star className="w-9 h-9 text-neutral-300 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-neutral-800">
              {reviews.length === 0
                ? "No product reviews submitted yet"
                : "No reviews match your filters"}
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Verified buyer reviews will appear here for moderation and store responses.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-[11px] uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Rating &amp; Title</th>
                  <th className="px-4 py-3">Media</th>
                  <th className="px-4 py-3">Verified</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {paginated.map((rev) => (
                  <tr key={rev.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-neutral-900">
                        {rev.customerName}
                      </p>
                      <p className="text-[10px] text-neutral-500">
                        {rev.customerEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {rev.productImage && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={rev.productImage}
                            alt={rev.productName}
                            className="w-9 h-10 rounded object-cover border border-neutral-200 shrink-0"
                          />
                        )}
                        <span className="font-medium text-neutral-800">
                          {rev.productName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-[220px]">
                      <div className="flex items-center gap-0.5 text-[#A98B5E]">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3 h-3 ${
                              s <= rev.rating
                                ? "fill-[#A98B5E] text-[#A98B5E]"
                                : "text-neutral-200"
                            }`}
                          />
                        ))}
                      </div>
                      <p className="mt-1 font-medium text-neutral-900 truncate">
                        {rev.reviewTitle || "(No title)"}
                      </p>
                      {rev.adminResponse?.text && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 mt-0.5">
                          <MessageSquare className="w-2.5 h-2.5" /> Replied
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2 text-neutral-600">
                        <span className="inline-flex items-center gap-1">
                          <ImageIcon className="w-3.5 h-3.5" />
                          {rev.images?.length || 0}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Video className="w-3.5 h-3.5" />
                          {rev.videos?.length || 0}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {rev.verifiedPurchase ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                          <BadgeCheck className="w-3.5 h-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="text-[10px] text-neutral-400">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${STATUS_STYLE[rev.status]}`}
                        >
                          {rev.status}
                        </span>
                        {rev.featuredInCommunity && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#D8C5A3] bg-[#FBF7EF] text-[#8F7040] text-[9.5px] font-semibold uppercase tracking-wide">
                            <Sparkles className="w-2.5 h-2.5" />
                            Our Community
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                      {new Date(rev.createdAt).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(rev)}
                          title="View Full Review & Reply"
                          className="p-1.5 rounded hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCommunity(rev)}
                          title={
                            rev.featuredInCommunity
                              ? "Remove from Our Community (Homepage)"
                              : "Feature in Our Community (Homepage)"
                          }
                          className={`p-1.5 rounded cursor-pointer transition-colors ${
                            rev.featuredInCommunity
                              ? "bg-[#FBF7EF] text-[#A98B5E] hover:bg-[#F3E9D4]"
                              : "hover:bg-amber-50 text-neutral-400 hover:text-[#A98B5E]"
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>
                        {rev.status !== "approved" && (
                          <button
                            type="button"
                            onClick={() => handleAction(rev.id, "approve")}
                            title="Approve"
                            className="p-1.5 rounded hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {rev.status !== "rejected" && (
                          <button
                            type="button"
                            onClick={() => handleAction(rev.id, "reject")}
                            title="Reject"
                            className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {rev.status !== "hidden" && (
                          <button
                            type="button"
                            onClick={() => handleAction(rev.id, "hide")}
                            title="Hide"
                            className="p-1.5 rounded hover:bg-neutral-100 text-neutral-500 cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(rev.id)}
                          title="Delete Permanently"
                          className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-neutral-200 flex items-center justify-between text-xs">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-1.5">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const p = idx + 1;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPage(p)}
                    className={`w-7 h-7 rounded border cursor-pointer ${
                      p === page
                        ? "bg-[#211A16] text-white border-[#211A16]"
                        : "bg-white text-neutral-700 border-neutral-300"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Review Details Modal */}
      {selectedReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSelectedReviewId(null)}
          />
          <div className="relative w-full max-w-[780px] max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h3 className="font-semibold text-base text-neutral-900">
                  Review Details — {selectedReview.productName}
                </h3>
                <p className="text-xs text-neutral-500">
                  Submitted{" "}
                  {new Date(selectedReview.createdAt).toLocaleString("en-IN")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReviewId(null)}
                className="p-1 rounded hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer & Order Verification Audit */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-neutral-50 border border-neutral-200 text-xs">
              <div>
                <p className="font-semibold text-neutral-800 mb-1">
                  Customer Information
                </p>
                <p>Name: {selectedReview.customerName}</p>
                <p>Email: {selectedReview.customerEmail}</p>
                <p className="text-neutral-500">
                  UID: <code>{selectedReview.customerId}</code>
                </p>
              </div>
              <div>
                <p className="font-semibold text-neutral-800 mb-1">
                  Verified Purchase Audit
                </p>
                <p>
                  Verified:{" "}
                  <strong className="text-emerald-700">
                    {selectedReview.verifiedPurchase ? "Yes" : "No"}
                  </strong>
                </p>
                <p>
                  Order ID: <code>{selectedReview.orderId || "—"}</code>
                </p>
                <p>
                  Order Item ID: <code>{selectedReview.orderItemId || "—"}</code>
                </p>
                <p>
                  Purchase Date:{" "}
                  {selectedReview.purchaseDate
                    ? new Date(selectedReview.purchaseDate).toLocaleDateString(
                        "en-IN"
                      )
                    : "—"}
                </p>
              </div>
            </div>

            {/* Review Content or Inline Editor */}
            {editMode ? (
              <form
                onSubmit={handleSaveEdit}
                className="space-y-3 p-4 rounded-xl border border-neutral-200"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span>Rating:</span>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setEditRating(s)}
                      className="cursor-pointer"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          s <= editRating
                            ? "fill-[#A98B5E] text-[#A98B5E]"
                            : "text-neutral-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Review Title"
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
                <textarea
                  rows={4}
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg text-sm"
                />
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setEditMode(false)}
                    className="px-3 py-1.5 border rounded-lg text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 bg-[#211A16] text-white rounded-lg text-xs cursor-pointer"
                  >
                    Save Edit
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${STATUS_STYLE[selectedReview.status]}`}
                    >
                      {selectedReview.status}
                    </span>
                    <span className="text-sm font-semibold">
                      {selectedReview.rating} / 5 ★
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditMode(true)}
                    className="inline-flex items-center gap-1 text-xs text-neutral-600 hover:text-black cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Review
                  </button>
                </div>
                {selectedReview.reviewTitle && (
                  <h4 className="font-semibold text-base text-neutral-900">
                    {selectedReview.reviewTitle}
                  </h4>
                )}
                <p className="text-sm text-neutral-700 leading-relaxed">
                  {selectedReview.reviewText}
                </p>
              </div>
            )}

            {/* Media Gallery */}
            {((selectedReview.images?.length || 0) > 0 ||
              (selectedReview.videos?.length || 0) > 0) && (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Uploaded Media
                </p>
                {selectedReview.images?.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {selectedReview.images.map((img, i) => (
                      <button
                        key={img.publicId + i}
                        type="button"
                        onClick={() => setLightboxImage(img.url)}
                        className="w-24 h-24 rounded-lg overflow-hidden border border-neutral-200 cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.url}
                          alt={img.fileName}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
                {selectedReview.videos?.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {selectedReview.videos.map((vid, i) => (
                      <video
                        key={vid.publicId + i}
                        src={vid.url}
                        controls
                        className="w-64 rounded-lg border border-neutral-200 bg-black"
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Admin Response ("Response from Store") */}
            <form
              onSubmit={handleSaveReply}
              className="space-y-2.5 pt-4 border-t border-neutral-200"
            >
              <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-700">
                Response from Store
              </label>
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a public store response to this customer's review..."
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#211A16] text-white rounded-lg text-xs font-medium cursor-pointer"
                  >
                    {selectedReview.adminResponse?.text
                      ? "Update Response"
                      : "Post Response"}
                  </button>
                  {selectedReview.adminResponse?.text && (
                    <button
                      type="button"
                      onClick={handleDeleteReply}
                      className="px-3 py-2 border border-red-200 text-red-600 rounded-lg text-xs cursor-pointer"
                    >
                      Delete Response
                    </button>
                  )}
                </div>

                {/* Quick Moderation Controls */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleCommunity(selectedReview)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer border transition-colors ${
                      selectedReview.featuredInCommunity
                        ? "bg-[#A98B5E] text-white border-[#A98B5E] hover:bg-[#8F7040]"
                        : "bg-[#FBF7EF] text-[#8F7040] border-[#D8C5A3] hover:bg-[#F3E9D4]"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {selectedReview.featuredInCommunity
                      ? "In Our Community"
                      : "Add to Our Community"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(selectedReview.id, "approve")}
                    className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(selectedReview.id, "reject")}
                    className="px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs cursor-pointer"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(selectedReview.id, "hide")}
                    className="px-3 py-1.5 border border-neutral-300 rounded-lg text-xs cursor-pointer"
                  >
                    Hide
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedReview.id)}
                    className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImage}
            alt="Review attachment"
            className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
          />
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setConfirmDeleteId(null)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="font-semibold text-sm text-neutral-900">
              Permanently Delete Review?
            </h3>
            <p className="text-xs text-neutral-600">
              This will permanently remove the review, delete attached Cloudinary media, and recalculate product ratings.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteConfirmed(confirmDeleteId)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
