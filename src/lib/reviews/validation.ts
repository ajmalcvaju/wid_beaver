import type {
  ProductReview,
  RatingSummary,
  ReviewDashboardStats,
  ReviewSettings,
} from "@/types/review";

export const ALLOWED_REVIEW_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export const ALLOWED_REVIEW_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export function validateReviewImageFile(
  file: File,
  settings: ReviewSettings
): string | null {
  if (!settings.allowImageUpload) {
    return "Image uploads are currently disabled by store settings.";
  }
  if (!ALLOWED_REVIEW_IMAGE_TYPES.has(file.type)) {
    return "Invalid image format. Allowed: JPG, JPEG, PNG, WebP.";
  }
  const maxBytes = settings.maxImageSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return `Image "${file.name}" exceeds the ${settings.maxImageSizeMB} MB limit.`;
  }
  return null;
}

export function validateReviewVideoFile(
  file: File,
  durationSec: number | undefined,
  settings: ReviewSettings
): string | null {
  if (!settings.allowVideoUpload) {
    return "Video uploads are currently disabled by store settings.";
  }
  if (!ALLOWED_REVIEW_VIDEO_TYPES.has(file.type)) {
    return "Invalid video format. Supported formats: MP4, WebM, MOV.";
  }
  const maxBytes = settings.maxVideoSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return `Video "${file.name}" exceeds the ${settings.maxVideoSizeMB} MB limit.`;
  }
  if (
    durationSec !== undefined &&
    !Number.isNaN(durationSec) &&
    durationSec > settings.maxVideoDurationSec
  ) {
    return `Video duration (${Math.ceil(durationSec)}s) exceeds the ${settings.maxVideoDurationSec}s limit.`;
  }
  return null;
}

export function validateReviewPayload(
  input: {
    rating: number;
    reviewTitle?: string;
    reviewText?: string;
    imagesCount: number;
    videosCount: number;
  },
  settings: ReviewSettings
): string | null {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return "Please select a star rating between 1 and 5.";
  }

  if (settings.enableWrittenReview) {
    const text = (input.reviewText || "").trim();
    if (text.length < settings.minReviewLength) {
      return `Review must be at least ${settings.minReviewLength} characters.`;
    }
    if (text.length > settings.maxReviewLength) {
      return `Review cannot exceed ${settings.maxReviewLength} characters.`;
    }
  }

  if (input.imagesCount > 0 && !settings.allowImageUpload) {
    return "Image uploads are disabled in store settings.";
  }
  if (input.imagesCount > settings.maxImagesPerReview) {
    return `You can upload at most ${settings.maxImagesPerReview} images per review.`;
  }

  if (input.videosCount > 0 && !settings.allowVideoUpload) {
    return "Video uploads are disabled in store settings.";
  }
  if (input.videosCount > settings.maxVideosPerReview) {
    return `You can upload at most ${settings.maxVideosPerReview} video(s) per review.`;
  }

  return null;
}

/** Calculate rating summary using APPROVED reviews only */
export function computeRatingSummary(reviews: ProductReview[]): RatingSummary {
  const approved = reviews.filter((r) => r.status === "approved");
  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;

  for (const r of approved) {
    const star = Math.min(5, Math.max(1, Math.round(r.rating))) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    dist[star] += 1;
    sum += star;
  }

  return {
    averageRating:
      approved.length > 0 ? Number((sum / approved.length).toFixed(1)) : 0,
    totalApproved: approved.length,
    distribution: dist,
  };
}

export function computeReviewDashboardStats(
  reviews: ProductReview[]
): ReviewDashboardStats {
  const approved = reviews.filter((r) => r.status === "approved");
  const pending = reviews.filter((r) => r.status === "pending");
  const rejected = reviews.filter((r) => r.status === "rejected");
  const hidden = reviews.filter((r) => r.status === "hidden");
  const withImages = reviews.filter((r) => (r.images?.length || 0) > 0);
  const withVideos = reviews.filter((r) => (r.videos?.length || 0) > 0);
  const avg =
    approved.length > 0
      ? Number(
          (
            approved.reduce((acc, r) => acc + r.rating, 0) / approved.length
          ).toFixed(1)
        )
      : 0;

  return {
    total: reviews.length,
    approved: approved.length,
    pending: pending.length,
    rejected: rejected.length,
    hidden: hidden.length,
    averageRating: avg,
    withImages: withImages.length,
    withVideos: withVideos.length,
  };
}

/** Read local video file duration in seconds via browser video element */
export function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(0);
      return;
    }
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration || 0);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    video.src = url;
  });
}
