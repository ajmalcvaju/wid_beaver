"use client";

import React, { useState } from "react";
import { Star, Upload, Trash2, RefreshCw, Video, Image as ImageIcon } from "lucide-react";
import type {
  ProductReview,
  ReviewImageMedia,
  ReviewSettings,
  ReviewVideoMedia,
} from "@/types/review";
import {
  deleteCloudinaryReviewMedia,
  uploadReviewImage,
  uploadReviewVideo,
} from "@/lib/cloudinary/upload";
import { validateReviewPayload } from "@/lib/reviews/validation";

interface ReviewFormProps {
  productId: string;
  settings: ReviewSettings;
  existingReview?: ProductReview | null;
  onCancel?: () => void;
  onSubmit: (data: {
    rating: number;
    reviewTitle: string;
    reviewText: string;
    images: ReviewImageMedia[];
    videos: ReviewVideoMedia[];
  }) => Promise<void>;
}

export function ReviewForm({
  productId,
  settings,
  existingReview,
  onCancel,
  onSubmit,
}: ReviewFormProps) {
  const [rating, setRating] = useState<number>(existingReview?.rating || 5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewTitle, setReviewTitle] = useState(
    existingReview?.reviewTitle || ""
  );
  const [reviewText, setReviewText] = useState(
    existingReview?.reviewText || ""
  );
  const [images, setImages] = useState<ReviewImageMedia[]>(
    existingReview?.images || []
  );
  const [videos, setVideos] = useState<ReviewVideoMedia[]>(
    existingReview?.videos || []
  );

  const [imgProgress, setImgProgress] = useState<number | null>(null);
  const [vidProgress, setVidProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleImageFiles(
    e: React.ChangeEvent<HTMLInputElement>,
    replaceIndex?: number
  ) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError("");

    const remainingSlots =
      replaceIndex !== undefined
        ? 1
        : Math.max(0, settings.maxImagesPerReview - images.length);
    if (remainingSlots <= 0) {
      setError(`Maximum ${settings.maxImagesPerReview} images allowed per review.`);
      e.target.value = "";
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    try {
      for (const file of toUpload) {
        setImgProgress(10);
        const uploaded = await uploadReviewImage(
          file,
          productId,
          settings,
          (pct) => setImgProgress(pct)
        );
        if (replaceIndex !== undefined) {
          const old = images[replaceIndex];
          if (old?.publicId) {
            deleteCloudinaryReviewMedia(old.publicId, "image").catch(() => {});
          }
          setImages((prev) =>
            prev.map((item, idx) => (idx === replaceIndex ? uploaded : item))
          );
        } else {
          setImages((prev) => [...prev, uploaded]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setImgProgress(null);
      e.target.value = "";
    }
  }

  async function handleRemoveImage(idx: number) {
    const target = images[idx];
    setImages((prev) => prev.filter((_, i) => i !== idx));
    if (target?.publicId) {
      await deleteCloudinaryReviewMedia(target.publicId, "image").catch(() => {});
    }
  }

  async function handleVideoFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError("");

    if (videos.length >= settings.maxVideosPerReview) {
      setError(`Maximum ${settings.maxVideosPerReview} video(s) allowed per review.`);
      e.target.value = "";
      return;
    }

    try {
      setVidProgress(10);
      const uploaded = await uploadReviewVideo(
        files[0],
        productId,
        settings,
        (pct) => setVidProgress(pct)
      );
      setVideos((prev) => [...prev, uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video upload failed.");
    } finally {
      setVidProgress(null);
      e.target.value = "";
    }
  }

  async function handleRemoveVideo(idx: number) {
    const target = videos[idx];
    setVideos((prev) => prev.filter((_, i) => i !== idx));
    if (target?.publicId) {
      await deleteCloudinaryReviewMedia(target.publicId, "video").catch(() => {});
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const validationErr = validateReviewPayload(
      {
        rating,
        reviewTitle,
        reviewText,
        imagesCount: images.length,
        videosCount: videos.length,
      },
      settings
    );
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        rating,
        reviewTitle: reviewTitle.trim(),
        reviewText: reviewText.trim(),
        images,
        videos,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  const charCount = reviewText.trim().length;

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[10px] bg-[#F8F5F0] border border-[#D8CFC4] p-6 space-y-5"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
          {existingReview ? "EDIT YOUR REVIEW" : "WRITE A VERIFIED REVIEW"}
        </h3>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-[11px] uppercase tracking-[0.12em] text-[#6B5F56] hover:text-[#211A16] cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-[6px] bg-red-50 border border-red-200 text-[12px] text-red-700">
          {error}
        </div>
      )}

      {/* A. Star Rating */}
      <div>
        <label className="block text-[11px] uppercase tracking-[0.12em] text-[#6B5F56] mb-2">
          Your Rating *
        </label>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((star) => {
            const active = star <= (hoverRating || rating);
            return (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} out of 5`}
                className="p-0.5 cursor-pointer"
              >
                <Star
                  className={`w-6 h-6 transition-colors ${
                    active
                      ? "fill-[#A98B5E] text-[#A98B5E]"
                      : "text-[#D8CFC4]"
                  }`}
                />
              </button>
            );
          })}
          <span className="ml-2 text-[12px] font-medium text-[#211A16]">
            {rating} / 5
          </span>
        </div>
      </div>

      {/* B. Review Title (Controlled by Admin Setting) */}
      {settings.enableReviewTitle && (
        <div>
          <label className="block text-[11px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
            Review Title (Optional)
          </label>
          <input
            value={reviewTitle}
            onChange={(e) => setReviewTitle(e.target.value)}
            maxLength={140}
            placeholder="e.g. Excellent Quality and Fast Delivery"
            className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] text-[#211A16] focus:outline-none focus:border-[#211A16]"
          />
        </div>
      )}

      {/* C. Written Review (Controlled by Admin Setting) */}
      {settings.enableWrittenReview && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#6B5F56]">
              Written Review *
            </label>
            <span
              className={`text-[11px] ${
                charCount < settings.minReviewLength ||
                charCount > settings.maxReviewLength
                  ? "text-[#A98B5E]"
                  : "text-[#6B5F56]"
              }`}
            >
              {charCount} / {settings.maxReviewLength} chars (min{" "}
              {settings.minReviewLength})
            </span>
          </div>
          <textarea
            required
            rows={4}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            maxLength={settings.maxReviewLength}
            placeholder="Tell other buyers about the heavyweight cotton feel, fit, print sharpness, and packaging..."
            className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] text-[#211A16] focus:outline-none focus:border-[#211A16]"
          />
        </div>
      )}

      {/* D. Image Upload (Independently Controlled by allowImageUpload) */}
      {settings.allowImageUpload && (
        <div className="space-y-3 pt-2 border-t border-[#E5DDD3]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[#211A16] font-medium">
              <ImageIcon className="w-3.5 h-3.5 text-[#A98B5E]" />
              Add Photos ({images.length}/{settings.maxImagesPerReview})
            </label>
            <span className="text-[11px] text-[#6B5F56]">
              JPG, PNG, WebP · Max {settings.maxImageSizeMB} MB each
            </span>
          </div>

          {images.length < settings.maxImagesPerReview && (
            <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFFFFF] border border-dashed border-[#A98B5E] text-[11.5px] text-[#211A16] cursor-pointer hover:bg-[#EAE3DA]/60 transition-colors">
              <Upload className="w-3.5 h-3.5 text-[#A98B5E]" />
              {imgProgress !== null
                ? `Uploading image (${imgProgress}%)...`
                : "Select Product Photos"}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                disabled={imgProgress !== null}
                onChange={(e) => handleImageFiles(e)}
                className="hidden"
              />
            </label>
          )}

          {imgProgress !== null && (
            <div className="w-full h-1.5 bg-[#E5DDD3] rounded overflow-hidden">
              <div
                className="h-full bg-[#211A16] transition-all"
                style={{ width: `${imgProgress}%` }}
              />
            </div>
          )}

          {images.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {images.map((img, idx) => (
                <div
                  key={img.publicId + idx}
                  className="relative w-20 h-20 rounded-[6px] overflow-hidden border border-[#D8CFC4] bg-[#FFFFFF] group"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={img.fileName}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-[#211A16]/80 flex items-center justify-around py-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <label
                      title="Replace image"
                      className="text-white hover:text-[#C4A46E] cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => handleImageFiles(e, idx)}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      title="Remove image"
                      className="text-white hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* E. Video Upload (Independently Controlled by allowVideoUpload) */}
      {settings.allowVideoUpload && (
        <div className="space-y-3 pt-2 border-t border-[#E5DDD3]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-[#211A16] font-medium">
              <Video className="w-3.5 h-3.5 text-[#A98B5E]" />
              Add Video ({videos.length}/{settings.maxVideosPerReview})
            </label>
            <span className="text-[11px] text-[#6B5F56]">
              MP4/WebM · Max {settings.maxVideoSizeMB} MB · Up to{" "}
              {settings.maxVideoDurationSec}s
            </span>
          </div>

          {videos.length < settings.maxVideosPerReview && (
            <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFFFFF] border border-dashed border-[#A98B5E] text-[11.5px] text-[#211A16] cursor-pointer hover:bg-[#EAE3DA]/60 transition-colors">
              <Upload className="w-3.5 h-3.5 text-[#A98B5E]" />
              {vidProgress !== null
                ? `Uploading video (${vidProgress}%)...`
                : "Select Product Video"}
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                disabled={vidProgress !== null}
                onChange={handleVideoFiles}
                className="hidden"
              />
            </label>
          )}

          {vidProgress !== null && (
            <div className="w-full h-1.5 bg-[#E5DDD3] rounded overflow-hidden">
              <div
                className="h-full bg-[#211A16] transition-all"
                style={{ width: `${vidProgress}%` }}
              />
            </div>
          )}

          {videos.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {videos.map((vid, idx) => (
                <div
                  key={vid.publicId + idx}
                  className="relative w-44 rounded-[6px] overflow-hidden border border-[#D8CFC4] bg-[#000000]"
                >
                  <video
                    src={vid.url}
                    controls
                    className="w-full h-28 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveVideo(idx)}
                    aria-label="Remove video"
                    className="absolute top-1.5 right-1.5 p-1 rounded bg-[#211A16]/85 text-white hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] text-[#6B5F56]">
          {settings.requireAdminApproval
            ? "Reviews are published after store moderation."
            : "Your verified review will be published immediately."}
        </p>
        <button
          type="submit"
          disabled={submitting || imgProgress !== null || vidProgress !== null}
          className="bg-[#211A16] text-[#FFFFFF] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5 hover:bg-[#342A24] transition-colors cursor-pointer disabled:opacity-50"
        >
          {submitting
            ? "SUBMITTING..."
            : existingReview
            ? "UPDATE REVIEW"
            : "SUBMIT REVIEW"}
        </button>
      </div>
    </form>
  );
}
