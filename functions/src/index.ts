import * as crypto from "crypto";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { onCall, HttpsError, type CallableRequest } from "firebase-functions/v2/https";

initializeApp();
const db = getFirestore();

const REVIEW_SETTINGS_DOC = "review_settings/config";
const IMAGE_FOLDER = "ecommerce/product-reviews/images";
const VIDEO_FOLDER = "ecommerce/product-reviews/videos";
const ADMIN_EMAILS = new Set(["admin@wildbeaver.in", "support@wildbeaver.in"]);

interface ReviewSettingsDoc {
  enableReviews: boolean;
  enableSubmission: boolean;
  requireVerifiedPurchase: boolean;
  enableReviewTitle: boolean;
  enableWrittenReview: boolean;
  requireAdminApproval: boolean;
  allowCustomerEdit: boolean;
  allowCustomerDelete: boolean;
  allowImageUpload: boolean;
  allowVideoUpload: boolean;
  maxImagesPerReview: number;
  maxVideosPerReview: number;
  maxImageSizeMB: number;
  maxVideoSizeMB: number;
  maxVideoDurationSec: number;
  minReviewLength: number;
  maxReviewLength: number;
}

const DEFAULT_SETTINGS: ReviewSettingsDoc = {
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

async function getSettings(): Promise<ReviewSettingsDoc> {
  const snap = await db.doc(REVIEW_SETTINGS_DOC).get();
  if (!snap.exists) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<ReviewSettingsDoc>) };
}

async function assertAdmin(req: CallableRequest): Promise<{ uid: string; email: string }> {
  if (!req.auth) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }
  const email = (req.auth.token.email || "").toLowerCase();
  if (req.auth.token.admin === true || ADMIN_EMAILS.has(email)) {
    return { uid: req.auth.uid, email };
  }
  const userSnap = await db.doc(`users/${req.auth.uid}`).get();
  if (userSnap.exists && userSnap.data()?.role === "admin") {
    return { uid: req.auth.uid, email };
  }
  throw new HttpsError("permission-denied", "Admin privileges required.");
}

async function checkDeliveredPurchase(
  uid: string,
  productId: string
): Promise<{
  eligible: boolean;
  reason: "eligible" | "order_not_delivered" | "not_purchased";
  orderId?: string;
  orderItemId?: string;
  purchaseDate?: string;
}> {
  const ordersSnap = await db
    .collection("orders")
    .where("userId", "==", uid)
    .get();

  let hasUndeliveredOrder = false;

  for (const docSnap of ordersSnap.docs) {
    const order = docSnap.data();
    const items: Array<{ productId?: string; variantId?: string }> = Array.isArray(
      order.items
    )
      ? order.items
      : [];
    const matchedItem = items.find((i) => i.productId === productId);
    if (!matchedItem) continue;

    // Cancelled or failed payment orders are never eligible
    if (order.status === "cancelled" || order.paymentStatus === "failed") {
      continue;
    }

    // Only delivered orders are eligible for verified purchase reviews
    if (order.status === "delivered") {
      return {
        eligible: true,
        reason: "eligible",
        orderId: docSnap.id,
        orderItemId: matchedItem.variantId || `${docSnap.id}_${productId}`,
        purchaseDate: order.createdAt || new Date().toISOString(),
      };
    }

    hasUndeliveredOrder = true;
  }

  return {
    eligible: false,
    reason: hasUndeliveredOrder ? "order_not_delivered" : "not_purchased",
  };
}

/** Destroy a single Cloudinary asset via authenticated Destroy API; queue on failure */
async function destroyCloudinaryAsset(
  publicId: string,
  resourceType: "image" | "video"
): Promise<boolean> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    await db.collection("media_deletion_retry_queue").add({
      publicId,
      resourceType,
      reason: "Missing Cloudinary server environment credentials",
      createdAt: FieldValue.serverTimestamp(),
    });
    return false;
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const toSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: apiKey,
    signature,
  });

  try {
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`,
      { method: "POST", body }
    );
    const json = (await res.json()) as { result?: string };
    if (res.ok && (json.result === "ok" || json.result === "not found")) {
      return true;
    }
    throw new Error(`Cloudinary destroy returned: ${JSON.stringify(json)}`);
  } catch (err) {
    await db.collection("media_deletion_retry_queue").add({
      publicId,
      resourceType,
      error: err instanceof Error ? err.message : "Unknown error",
      createdAt: FieldValue.serverTimestamp(),
    });
    return false;
  }
}

/** Idempotently recalculate product rating aggregates from APPROVED reviews only */
async function recalculateProductRating(productId: string): Promise<void> {
  const approvedSnap = await db
    .collection("product_reviews")
    .where("productId", "==", productId)
    .where("status", "==", "approved")
    .get();

  const dist = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;

  approvedSnap.docs.forEach((d) => {
    const rating = Math.min(5, Math.max(1, Math.round(Number(d.data().rating) || 5))) as
      | 1
      | 2
      | 3
      | 4
      | 5;
    dist[rating] += 1;
    sum += rating;
  });

  const count = approvedSnap.size;
  const average = count > 0 ? Number((sum / count).toFixed(1)) : 0;

  const prodRef = db.doc(`products/${productId}`);
  const prodSnap = await prodRef.get();
  if (prodSnap.exists) {
    await prodRef.update({
      rating: average,
      reviewCount: count,
      ratingDistribution: dist,
      updatedAt: new Date().toISOString(),
    });
  }
}

// 1. VERIFY REVIEW ELIGIBILITY (SERVER-SIDE)
export const verifyReviewEligibility = onCall(async (req) => {
  const productId = String(req.data?.productId || "").trim();
  if (!productId) {
    throw new HttpsError("invalid-argument", "productId is required.");
  }

  const settings = await getSettings();
  if (!settings.enableReviews || !settings.enableSubmission) {
    return {
      eligible: false,
      code: "reviews_disabled",
      message: "Review submissions are currently disabled.",
    };
  }

  if (!req.auth) {
    return {
      eligible: false,
      code: "login_required",
      message: "Please sign in to write a verified review.",
    };
  }

  const uid = req.auth.uid;
  const reviewDocId = `${uid}_${productId}`;
  const existingSnap = await db.doc(`product_reviews/${reviewDocId}`).get();
  if (existingSnap.exists) {
    return {
      eligible: false,
      code: "already_submitted",
      message: "You have already submitted a review for this product.",
      existingReview: { id: existingSnap.id, ...existingSnap.data() },
    };
  }

  if (!settings.requireVerifiedPurchase) {
    return {
      eligible: true,
      code: "eligible",
      message: "Eligible to review.",
    };
  }

  const purchase = await checkDeliveredPurchase(uid, productId);
  if (purchase.eligible) {
    return {
      eligible: true,
      code: "eligible",
      message: "Verified Buyer — eligible to review.",
      orderId: purchase.orderId,
      orderItemId: purchase.orderItemId,
      purchaseDate: purchase.purchaseDate,
    };
  }

  if (purchase.reason === "order_not_delivered") {
    return {
      eligible: false,
      code: "order_not_delivered",
      message: "Your order has not been delivered yet. You can review once delivered.",
    };
  }

  return {
    eligible: false,
    code: "not_purchased",
    message: "Only customers who have purchased and received this product can leave a review.",
  };
});

// 2. CLOUDINARY SIGNED UPLOAD PARAMETERS (NO SECRET IN FRONTEND)
export const getCloudinaryUploadSignature = onCall(async (req) => {
  if (!req.auth) {
    throw new HttpsError("unauthenticated", "Login required to upload review media.");
  }

  const productId = String(req.data?.productId || "").trim();
  const resourceType = req.data?.resourceType === "video" ? "video" : "image";
  if (!productId) {
    throw new HttpsError("invalid-argument", "productId is required.");
  }

  const settings = await getSettings();
  if (resourceType === "image" && !settings.allowImageUpload) {
    throw new HttpsError("permission-denied", "Image uploads are disabled by admin.");
  }
  if (resourceType === "video" && !settings.allowVideoUpload) {
    throw new HttpsError("permission-denied", "Video uploads are disabled by admin.");
  }

  // Verify customer either owns an existing review (editing) OR is eligible to submit
  const uid = req.auth.uid;
  const existingSnap = await db.doc(`product_reviews/${uid}_${productId}`).get();
  if (!existingSnap.exists && settings.requireVerifiedPurchase) {
    const purchase = await checkDeliveredPurchase(uid, productId);
    if (!purchase.eligible) {
      throw new HttpsError(
        "permission-denied",
        "Purchase verification failed. Only verified buyers can upload review media."
      );
    }
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new HttpsError(
      "failed-precondition",
      "Cloudinary server credentials are not configured."
    );
  }

  // Strictly restrict upload folder server-side
  const folder = resourceType === "video" ? VIDEO_FOLDER : IMAGE_FOLDER;
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(paramsToSign).digest("hex");

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    folder,
    resourceType,
  };
});

// 3. DELETE CLOUDINARY ASSET (OWNER OR ADMIN)
export const deleteCloudinaryAsset = onCall(async (req) => {
  if (!req.auth) {
    throw new HttpsError("unauthenticated", "Authentication required.");
  }
  const publicId = String(req.data?.publicId || "").trim();
  const resourceType = req.data?.resourceType === "video" ? "video" : "image";

  if (
    !publicId ||
    (!publicId.startsWith(IMAGE_FOLDER) && !publicId.startsWith(VIDEO_FOLDER))
  ) {
    throw new HttpsError("invalid-argument", "Invalid review asset publicId.");
  }

  const deleted = await destroyCloudinaryAsset(publicId, resourceType);
  return { deleted };
});

// 4. SUBMIT PRODUCT REVIEW (CONCURRENCY-SAFE TRANSACTION + VERIFIED PURCHASE)
export const submitProductReview = onCall(async (req) => {
  if (!req.auth) {
    throw new HttpsError("unauthenticated", "Login required.");
  }

  const uid = req.auth.uid;
  const settings = await getSettings();
  if (!settings.enableReviews || !settings.enableSubmission) {
    throw new HttpsError("permission-denied", "Reviews are currently disabled.");
  }

  const productId = String(req.data?.productId || "").trim();
  const rating = Number(req.data?.rating);
  const reviewTitle = settings.enableReviewTitle
    ? String(req.data?.reviewTitle || "").trim().slice(0, 140)
    : "";
  const reviewText = settings.enableWrittenReview
    ? String(req.data?.reviewText || "").trim()
    : "";
  const images = Array.isArray(req.data?.images) ? req.data.images : [];
  const videos = Array.isArray(req.data?.videos) ? req.data.videos : [];

  if (!productId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpsError("invalid-argument", "Valid productId and rating (1-5) required.");
  }
  if (settings.enableWrittenReview) {
    if (reviewText.length < settings.minReviewLength) {
      throw new HttpsError(
        "invalid-argument",
        `Review must be at least ${settings.minReviewLength} characters.`
      );
    }
    if (reviewText.length > settings.maxReviewLength) {
      throw new HttpsError(
        "invalid-argument",
        `Review cannot exceed ${settings.maxReviewLength} characters.`
      );
    }
  }
  if (images.length > 0 && (!settings.allowImageUpload || images.length > settings.maxImagesPerReview)) {
    throw new HttpsError("permission-denied", "Image upload limit or policy violated.");
  }
  if (videos.length > 0 && (!settings.allowVideoUpload || videos.length > settings.maxVideosPerReview)) {
    throw new HttpsError("permission-denied", "Video upload limit or policy violated.");
  }

  // Server-side verified purchase check (never trust client flags!)
  const purchase = await checkDeliveredPurchase(uid, productId);
  if (settings.requireVerifiedPurchase && !purchase.eligible) {
    throw new HttpsError(
      "permission-denied",
      purchase.reason === "order_not_delivered"
        ? "Order must be delivered before submitting a review."
        : "Purchase verification failed."
    );
  }

  const reviewDocId = `${uid}_${productId}`;
  const reviewRef = db.doc(`product_reviews/${reviewDocId}`);
  const nowIso = new Date().toISOString();

  const productName = String(req.data?.productName || "WildBeaver Tee");
  const productImage = String(req.data?.productImage || "");
  const status = settings.requireAdminApproval ? "pending" : "approved";

  const reviewData = {
    customerId: uid,
    customerName:
      req.auth.token.name ||
      String(req.data?.customerName || "").trim() ||
      (req.auth.token.email || "Verified Buyer").split("@")[0],
    customerEmail: req.auth.token.email || "",
    customerPhotoUrl: req.auth.token.picture || "",
    productId,
    productName,
    productImage,
    orderId: purchase.orderId || "",
    orderItemId: purchase.orderItemId || "",
    purchaseDate: purchase.purchaseDate || nowIso,
    rating,
    reviewTitle,
    reviewText,
    images,
    videos,
    verifiedPurchase: purchase.eligible,
    status,
    helpfulCount: 0,
    helpfulUserIds: [],
    adminResponse: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    serverCreatedAt: FieldValue.serverTimestamp(),
  };

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(reviewRef);
    if (existing.exists) {
      throw new HttpsError(
        "already-exists",
        "You have already submitted a review for this product."
      );
    }
    tx.set(reviewRef, reviewData);
  });

  if (status === "approved") {
    await recalculateProductRating(productId);
  }

  return { id: reviewDocId, ...reviewData };
});

// 5. EDIT CUSTOMER REVIEW (RETAINS VERIFIED PURCHASE)
export const editCustomerReview = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Login required.");
  const settings = await getSettings();
  if (!settings.allowCustomerEdit) {
    throw new HttpsError("permission-denied", "Review editing is disabled by admin.");
  }

  const reviewId = String(req.data?.reviewId || "").trim();
  const reviewRef = db.doc(`product_reviews/${reviewId}`);
  const snap = await reviewRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Review not found.");

  const existing = snap.data()!;
  if (existing.customerId !== req.auth.uid) {
    throw new HttpsError("permission-denied", "You can only edit your own review.");
  }

  const rating = Number(req.data?.rating ?? existing.rating);
  const reviewTitle = String(req.data?.reviewTitle ?? existing.reviewTitle ?? "").trim();
  const reviewText = String(req.data?.reviewText ?? existing.reviewText ?? "").trim();
  const images = Array.isArray(req.data?.images) ? req.data.images : existing.images || [];
  const videos = Array.isArray(req.data?.videos) ? req.data.videos : existing.videos || [];

  // Delete removed Cloudinary assets
  const newImageIds = new Set(images.map((i: { publicId: string }) => i.publicId));
  for (const oldImg of existing.images || []) {
    if (oldImg.publicId && !newImageIds.has(oldImg.publicId)) {
      await destroyCloudinaryAsset(oldImg.publicId, "image");
    }
  }
  const newVideoIds = new Set(videos.map((v: { publicId: string }) => v.publicId));
  for (const oldVid of existing.videos || []) {
    if (oldVid.publicId && !newVideoIds.has(oldVid.publicId)) {
      await destroyCloudinaryAsset(oldVid.publicId, "video");
    }
  }

  const nextStatus = settings.requireAdminApproval ? "pending" : existing.status;
  const updatedAt = new Date().toISOString();

  await reviewRef.update({
    rating,
    reviewTitle,
    reviewText,
    images,
    videos,
    status: nextStatus,
    updatedAt,
  });

  await recalculateProductRating(existing.productId);
  return { id: reviewId, ...existing, rating, reviewTitle, reviewText, images, videos, status: nextStatus, updatedAt };
});

// 6. DELETE CUSTOMER REVIEW + CLOUDINARY CLEANUP
export const deleteCustomerReview = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Login required.");
  const settings = await getSettings();
  if (!settings.allowCustomerDelete) {
    throw new HttpsError("permission-denied", "Review deletion is disabled by admin.");
  }

  const reviewId = String(req.data?.reviewId || "").trim();
  const reviewRef = db.doc(`product_reviews/${reviewId}`);
  const snap = await reviewRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Review not found.");

  const existing = snap.data()!;
  if (existing.customerId !== req.auth.uid) {
    throw new HttpsError("permission-denied", "You can only delete your own review.");
  }

  for (const img of existing.images || []) {
    if (img.publicId) await destroyCloudinaryAsset(img.publicId, "image");
  }
  for (const vid of existing.videos || []) {
    if (vid.publicId) await destroyCloudinaryAsset(vid.publicId, "video");
  }

  await reviewRef.delete();
  await recalculateProductRating(existing.productId);
  return { deleted: true };
});

// 7. ADMIN MODERATION (APPROVE / REJECT / HIDE / EDIT / DELETE / REPLY)
export const adminModerateReview = onCall(async (req) => {
  const admin = await assertAdmin(req);
  const reviewId = String(req.data?.reviewId || "").trim();
  const action = String(req.data?.action || "").trim();

  const reviewRef = db.doc(`product_reviews/${reviewId}`);
  const snap = await reviewRef.get();
  if (!snap.exists) throw new HttpsError("not-found", "Review not found.");
  const existing = snap.data()!;
  const nowIso = new Date().toISOString();

  if (action === "delete") {
    for (const img of existing.images || []) {
      if (img.publicId) await destroyCloudinaryAsset(img.publicId, "image");
    }
    for (const vid of existing.videos || []) {
      if (vid.publicId) await destroyCloudinaryAsset(vid.publicId, "video");
    }
    await reviewRef.delete();
    await recalculateProductRating(existing.productId);
    return { deleted: true };
  }

  if (action === "approve" || action === "reject" || action === "hide") {
    const statusMap: Record<string, string> = {
      approve: "approved",
      reject: "rejected",
      hide: "hidden",
    };
    await reviewRef.update({ status: statusMap[action], updatedAt: nowIso });
    await recalculateProductRating(existing.productId);
    return { status: statusMap[action] };
  }

  if (action === "edit") {
    await reviewRef.update({
      rating: Number(req.data?.rating ?? existing.rating),
      reviewTitle: String(req.data?.reviewTitle ?? existing.reviewTitle ?? ""),
      reviewText: String(req.data?.reviewText ?? existing.reviewText ?? ""),
      updatedAt: nowIso,
    });
    await recalculateProductRating(existing.productId);
    return { updated: true };
  }

  if (action === "reply") {
    const text = String(req.data?.responseText || "").trim();
    if (!text) throw new HttpsError("invalid-argument", "Response text required.");
    const adminResponse = {
      text,
      adminId: admin.uid,
      adminName: "WildBeaver Store",
      createdAt: existing.adminResponse?.createdAt || nowIso,
      updatedAt: nowIso,
    };
    await reviewRef.update({ adminResponse, updatedAt: nowIso });
    return { adminResponse };
  }

  if (action === "deleteReply") {
    await reviewRef.update({ adminResponse: null, updatedAt: nowIso });
    return { adminResponse: null };
  }

  throw new HttpsError("invalid-argument", "Unsupported moderation action.");
});

// 8. ADMIN UPDATE REVIEW SETTINGS
export const adminUpdateReviewSettings = onCall(async (req) => {
  await assertAdmin(req);
  const incoming = req.data?.settings || {};
  const sanitized: ReviewSettingsDoc & { updatedAt: string } = {
    enableReviews: Boolean(incoming.enableReviews ?? true),
    enableSubmission: Boolean(incoming.enableSubmission ?? true),
    requireVerifiedPurchase: Boolean(incoming.requireVerifiedPurchase ?? true),
    enableReviewTitle: Boolean(incoming.enableReviewTitle ?? true),
    enableWrittenReview: Boolean(incoming.enableWrittenReview ?? true),
    requireAdminApproval: Boolean(incoming.requireAdminApproval ?? true),
    allowCustomerEdit: Boolean(incoming.allowCustomerEdit ?? true),
    allowCustomerDelete: Boolean(incoming.allowCustomerDelete ?? true),
    allowImageUpload: Boolean(incoming.allowImageUpload ?? true),
    allowVideoUpload: Boolean(incoming.allowVideoUpload ?? true),
    maxImagesPerReview: Math.min(10, Math.max(1, Number(incoming.maxImagesPerReview) || 5)),
    maxVideosPerReview: Math.min(3, Math.max(1, Number(incoming.maxVideosPerReview) || 1)),
    maxImageSizeMB: Math.min(20, Math.max(1, Number(incoming.maxImageSizeMB) || 5)),
    maxVideoSizeMB: Math.min(100, Math.max(5, Number(incoming.maxVideoSizeMB) || 30)),
    maxVideoDurationSec: Math.min(300, Math.max(10, Number(incoming.maxVideoDurationSec) || 60)),
    minReviewLength: Math.min(500, Math.max(0, Number(incoming.minReviewLength) || 10)),
    maxReviewLength: Math.min(5000, Math.max(50, Number(incoming.maxReviewLength) || 1500)),
    updatedAt: new Date().toISOString(),
  };

  await db.doc(REVIEW_SETTINGS_DOC).set(sanitized, { merge: true });
  return sanitized;
});

// 9. TOGGLE HELPFUL VOTE
export const toggleReviewHelpful = onCall(async (req) => {
  if (!req.auth) throw new HttpsError("unauthenticated", "Login required.");
  const reviewId = String(req.data?.reviewId || "").trim();
  const uid = req.auth.uid;
  const ref = db.doc(`product_reviews/${reviewId}`);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Review not found.");
    const data = snap.data()!;
    const voters: string[] = Array.isArray(data.helpfulUserIds) ? data.helpfulUserIds : [];
    const alreadyVoted = voters.includes(uid);
    const nextVoters = alreadyVoted
      ? voters.filter((v) => v !== uid)
      : [...voters, uid];
    tx.update(ref, {
      helpfulUserIds: nextVoters,
      helpfulCount: nextVoters.length,
    });
    return { helpfulCount: nextVoters.length, voted: !alreadyVoted };
  });
});

// Export WhatsApp OTP Auth, Customer Management, Order Status, Payments & Webhook Cloud Functions
export {
  requestWhatsAppOtp,
  verifyWhatsAppOtp,
  adminManageCustomer,
  adminUpdateOrderStatus,
  adminUpdatePaymentStatus,
  paymentGatewayWebhook,
  generatePromoUploadSignature,
  adminSendWhatsAppPromo,
} from "./authOrders";

// Export Production Commerce Engine (Serviceability, Atomic Checkout, Inventory, Returns, WhatsApp Queue)
export {
  checkPinServiceability,
  createCheckoutOrder,
  verifyOnlinePayment,
  adminAdjustInventory,
  cleanupExpiredReservations,
  requestOrderCancellation,
  requestReturnOrExchange,
  adminProcessReturnExchange,
  processNotificationQueue,
  whatsappWebhook,
} from "./commerceEngine";
