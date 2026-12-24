export type ReviewStatus = "pending" | "approved" | "rejected" | "hidden";

export interface ReviewImageMedia {
  url: string;
  publicId: string;
  fileName: string;
  fileSize: number;
  format: string;
}

export interface ReviewVideoMedia {
  url: string;
  publicId: string;
  thumbnailUrl?: string;
  fileName: string;
  fileSize: number;
  duration?: number;
  format: string;
}

export interface AdminReviewResponse {
  text: string;
  adminId: string;
  adminName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductReview {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhotoUrl?: string;
  productId: string;
  productName: string;
  productImage: string;
  orderId: string;
  orderItemId: string;
  purchaseDate?: string;
  rating: number; // 1..5
  reviewTitle?: string;
  reviewText?: string;
  images: ReviewImageMedia[];
  videos: ReviewVideoMedia[];
  verifiedPurchase: boolean;
  status: ReviewStatus;
  featuredInCommunity?: boolean;
  helpfulCount: number;
  helpfulUserIds?: string[];
  adminResponse?: AdminReviewResponse | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewSettings {
  enableReviews: boolean;
  enableSubmission: boolean;
  requireVerifiedPurchase: boolean;
  enableReviewTitle: boolean;
  enableWrittenReview: boolean;
  requireAdminApproval: boolean;
  allowCustomerEdit: boolean;
  allowCustomerDelete: boolean;

  // Independent Media Upload Toggles
  allowImageUpload: boolean;
  allowVideoUpload: boolean;

  // Limits & Validation
  maxImagesPerReview: number;
  maxVideosPerReview: number;
  maxImageSizeMB: number;
  maxVideoSizeMB: number;
  maxVideoDurationSec: number;
  minReviewLength: number;
  maxReviewLength: number;

  updatedAt?: string;
}

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = {
  enableReviews: true,
  enableSubmission: true,
  requireVerifiedPurchase: true,
  enableReviewTitle: true,
  enableWrittenReview: true,
  requireAdminApproval: true,
  allowCustomerEdit: true,
  allowCustomerDelete: true,
  allowImageUpload: true,
  allowVideoUpload: true,
  maxImagesPerReview: 5,
  maxVideosPerReview: 1,
  maxImageSizeMB: 5,
  maxVideoSizeMB: 30,
  maxVideoDurationSec: 60,
  minReviewLength: 10,
  maxReviewLength: 1500,
};

export type ReviewEligibilityCode =
  | "eligible"
  | "already_submitted"
  | "order_not_delivered"
  | "not_purchased"
  | "login_required"
  | "reviews_disabled";

export interface ReviewEligibilityResult {
  eligible: boolean;
  code: ReviewEligibilityCode;
  message: string;
  orderId?: string;
  orderItemId?: string;
  purchaseDate?: string;
  existingReview?: ProductReview;
}

export interface RatingSummary {
  averageRating: number;
  totalApproved: number;
  distribution: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
}

export interface ReviewDashboardStats {
  total: number;
  approved: number;
  pending: number;
  rejected: number;
  hidden: number;
  averageRating: number;
  withImages: number;
  withVideos: number;
}
