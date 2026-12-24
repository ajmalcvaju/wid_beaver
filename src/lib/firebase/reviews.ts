import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions, isFirebaseConfigured } from "./client";
import { fetchOrders } from "./firestore";
import {
  DEFAULT_REVIEW_SETTINGS,
  type ProductReview,
  type ReviewEligibilityResult,
  type ReviewImageMedia,
  type ReviewSettings,
  type ReviewStatus,
  type ReviewVideoMedia,
} from "@/types/review";
import { validateReviewPayload } from "@/lib/reviews/validation";
import type { UserProfile } from "@/types/ecommerce";

const LOCAL_REVIEWS_KEY = "wb_product_reviews_v2";
const LOCAL_REVIEW_SETTINGS_KEY = "wb_review_settings_v1";
const REVIEWS_EVENT = "wb:reviews-updated";
const SETTINGS_EVENT = "wb:review-settings-updated";

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T, eventName: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(eventName));
  } catch {
    // ignore
  }
}

/** Real-time subscription to global review_settings/config */
export function subscribeReviewSettings(
  onUpdate: (settings: ReviewSettings) => void
): Unsubscribe {
  if (isFirebaseConfigured && db) {
    return onSnapshot(
      doc(db, "review_settings", "config"),
      (snap) => {
        if (snap.exists()) {
          onUpdate({
            ...DEFAULT_REVIEW_SETTINGS,
            ...(snap.data() as Partial<ReviewSettings>),
          });
        } else {
          onUpdate(DEFAULT_REVIEW_SETTINGS);
        }
      },
      () => onUpdate(readLocal(LOCAL_REVIEW_SETTINGS_KEY, DEFAULT_REVIEW_SETTINGS))
    );
  }

  onUpdate(readLocal(LOCAL_REVIEW_SETTINGS_KEY, DEFAULT_REVIEW_SETTINGS));
  if (typeof window === "undefined") return () => {};
  const handler = () =>
    onUpdate(readLocal(LOCAL_REVIEW_SETTINGS_KEY, DEFAULT_REVIEW_SETTINGS));
  window.addEventListener(SETTINGS_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

export async function fetchReviewSettings(): Promise<ReviewSettings> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "review_settings", "config"));
      if (snap.exists()) {
        return {
          ...DEFAULT_REVIEW_SETTINGS,
          ...(snap.data() as Partial<ReviewSettings>),
        };
      }
    } catch {
      // fallback
    }
  }
  return readLocal(LOCAL_REVIEW_SETTINGS_KEY, DEFAULT_REVIEW_SETTINGS);
}

/** Admin: Update review_settings/config */
export async function updateReviewSettings(
  settings: ReviewSettings
): Promise<ReviewSettings> {
  const updated: ReviewSettings = {
    ...settings,
    updatedAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "review_settings", "config"), updated, { merge: true });
    return updated;
  }

  writeLocal(LOCAL_REVIEW_SETTINGS_KEY, updated, SETTINGS_EVENT);
  return updated;
}

/** Real-time subscription to APPROVED reviews for a product (public) */
export function subscribeApprovedProductReviews(
  productId: string,
  onUpdate: (reviews: ProductReview[]) => void
): Unsubscribe {
  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, "product_reviews"),
      where("productId", "==", productId),
      where("status", "==", "approved"),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(
      q,
      (snap) => {
        onUpdate(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProductReview, "id">),
          }))
        );
      },
      () => {
        const all = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
        onUpdate(
          all.filter((r) => r.productId === productId && r.status === "approved")
        );
      }
    );
  }

  const emit = () => {
    const all = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
    onUpdate(
      all
        .filter((r) => r.productId === productId && r.status === "approved")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
  };
  emit();
  if (typeof window === "undefined") return () => {};
  window.addEventListener(REVIEWS_EVENT, emit);
  window.addEventListener("storage", emit);
  return () => {
    window.removeEventListener(REVIEWS_EVENT, emit);
    window.removeEventListener("storage", emit);
  };
}

/** Public: Real-time subscription to approved reviews featured in "Our Community" on the homepage */
export function subscribeCommunityReviews(
  onUpdate: (reviews: ProductReview[]) => void
): Unsubscribe {
  const sortReviews = (list: ProductReview[]) =>
    list
      .filter((r) => r.status === "approved" && r.featuredInCommunity === true)
      .sort((a, b) =>
        (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
      );

  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, "product_reviews"),
      where("featuredInCommunity", "==", true)
    );
    return onSnapshot(
      q,
      (snap) => {
        const mapped = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ProductReview, "id">),
        }));
        onUpdate(sortReviews(mapped));
      },
      () => {
        const all = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
        onUpdate(sortReviews(all));
      }
    );
  }

  const emit = () => {
    const all = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
    onUpdate(sortReviews(all));
  };
  emit();
  if (typeof window === "undefined") return () => {};
  window.addEventListener(REVIEWS_EVENT, emit);
  window.addEventListener("storage", emit);
  return () => {
    window.removeEventListener(REVIEWS_EVENT, emit);
    window.removeEventListener("storage", emit);
  };
}

/** Admin: Real-time subscription to ALL product reviews */
export function subscribeAllProductReviews(
  onUpdate: (reviews: ProductReview[]) => void
): Unsubscribe {
  if (isFirebaseConfigured && db) {
    const q = query(
      collection(db, "product_reviews"),
      orderBy("createdAt", "desc")
    );
    return onSnapshot(
      q,
      (snap) => {
        onUpdate(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProductReview, "id">),
          }))
        );
      },
      () => onUpdate(readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []))
    );
  }

  const emit = () => {
    const all = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
    onUpdate([...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  };
  emit();
  if (typeof window === "undefined") return () => {};
  window.addEventListener(REVIEWS_EVENT, emit);
  window.addEventListener("storage", emit);
  return () => {
    window.removeEventListener(REVIEWS_EVENT, emit);
    window.removeEventListener("storage", emit);
  };
}

/** Customer: Fetch all reviews submitted by logged-in customer (My Reviews) */
export async function fetchCustomerReviews(
  customerId: string
): Promise<ProductReview[]> {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "product_reviews"),
        where("customerId", "==", customerId),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ProductReview, "id">),
      }));
    } catch {
      // fallback
    }
  }
  const all = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
  return all
    .filter((r) => r.customerId === customerId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Verify Purchase Eligibility (Server-side Cloud Function when configured; strict local mirror otherwise) */
export async function checkReviewEligibility(
  productId: string,
  user: UserProfile | null,
  settings: ReviewSettings
): Promise<ReviewEligibilityResult> {
  if (!settings.enableReviews || !settings.enableSubmission) {
    return {
      eligible: false,
      code: "reviews_disabled",
      message: "Review submissions are currently disabled.",
    };
  }

  if (!user) {
    return {
      eligible: false,
      code: "login_required",
      message: "Please sign in to write a verified review.",
    };
  }

  // Check existing review directly in Firestore (when configured) or local fallback
  let existing: ProductReview | undefined;
  if (isFirebaseConfigured && db) {
    try {
      const existingSnap = await getDocs(
        query(
          collection(db, "product_reviews"),
          where("customerId", "==", user.uid),
          where("productId", "==", productId)
        )
      );
      if (!existingSnap.empty) {
        const first = existingSnap.docs[0];
        existing = {
          id: first.id,
          ...(first.data() as Omit<ProductReview, "id">),
        };
      }
    } catch {
      // ignore read errors and continue eligibility check
    }
  } else {
    const allReviews = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
    existing = allReviews.find(
      (r) => r.customerId === user.uid && r.productId === productId
    );
  }

  if (existing) {
    return {
      eligible: false,
      code: "already_submitted",
      message: "You have already submitted a review for this product.",
      existingReview: existing,
    };
  }

  if (!settings.requireVerifiedPurchase) {
    return {
      eligible: true,
      code: "eligible",
      message: "Eligible to review.",
    };
  }

  const orders = await fetchOrders(user.uid);
  let hasUndelivered = false;

  for (const order of orders) {
    const matched = order.items.find((i) => i.productId === productId);
    if (!matched) continue;
    if (order.status === "cancelled" || order.paymentStatus === "failed") {
      continue;
    }
    if (order.status === "delivered") {
      return {
        eligible: true,
        code: "eligible",
        message: "Verified Purchase — you are eligible to review this product.",
        orderId: order.id,
        orderItemId: matched.variantId,
        purchaseDate: order.createdAt,
      };
    }
    hasUndelivered = true;
  }

  if (hasUndelivered) {
    return {
      eligible: false,
      code: "order_not_delivered",
      message: "Order Not Delivered Yet — you can submit a review once delivered.",
    };
  }

  return {
    eligible: false,
    code: "not_purchased",
    message:
      "Purchase Verification Failed — only verified buyers who received this product can review it.",
  };
}

/** Submit Verified Product Review */
export async function submitVerifiedReview(params: {
  productId: string;
  productName: string;
  productImage: string;
  rating: number;
  reviewTitle?: string;
  reviewText?: string;
  images: ReviewImageMedia[];
  videos: ReviewVideoMedia[];
  user: UserProfile;
  settings: ReviewSettings;
}): Promise<ProductReview> {
  const validationErr = validateReviewPayload(
    {
      rating: params.rating,
      reviewTitle: params.reviewTitle,
      reviewText: params.reviewText,
      imagesCount: params.images.length,
      videosCount: params.videos.length,
    },
    params.settings
  );
  if (validationErr) throw new Error(validationErr);

  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<Record<string, unknown>, ProductReview>(
      functions,
      "submitProductReview"
    );
    const { data } = await fn({
      productId: params.productId,
      productName: params.productName,
      productImage: params.productImage,
      customerName: params.user.displayName,
      rating: params.rating,
      reviewTitle: params.reviewTitle || "",
      reviewText: params.reviewText || "",
      images: params.images,
      videos: params.videos,
    });
    return data;
  }

  // Local mirror enforcing identical server rules
  const eligibility = await checkReviewEligibility(
    params.productId,
    params.user,
    params.settings
  );
  if (!eligibility.eligible) {
    throw new Error(eligibility.message);
  }

  const now = new Date().toISOString();
  const review: ProductReview = {
    id: `${params.user.uid}_${params.productId}`,
    customerId: params.user.uid,
    customerName: params.user.displayName,
    customerEmail: params.user.email,
    productId: params.productId,
    productName: params.productName,
    productImage: params.productImage,
    orderId: eligibility.orderId || "",
    orderItemId: eligibility.orderItemId || "",
    purchaseDate: eligibility.purchaseDate || now,
    rating: params.rating,
    reviewTitle: params.settings.enableReviewTitle
      ? (params.reviewTitle || "").trim()
      : "",
    reviewText: params.settings.enableWrittenReview
      ? (params.reviewText || "").trim()
      : "",
    images: params.images,
    videos: params.videos,
    verifiedPurchase: Boolean(eligibility.orderId),
    status: params.settings.requireAdminApproval ? "pending" : "approved",
    helpfulCount: 0,
    helpfulUserIds: [],
    adminResponse: null,
    createdAt: now,
    updatedAt: now,
  };

  const current = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
  if (current.some((r) => r.id === review.id)) {
    throw new Error("You have already submitted a review for this product.");
  }
  writeLocal(LOCAL_REVIEWS_KEY, [review, ...current], REVIEWS_EVENT);
  return review;
}

/** Customer: Edit Own Review */
export async function editMyReview(params: {
  reviewId: string;
  rating: number;
  reviewTitle?: string;
  reviewText?: string;
  images: ReviewImageMedia[];
  videos: ReviewVideoMedia[];
  user: UserProfile;
  settings: ReviewSettings;
}): Promise<ProductReview> {
  if (!params.settings.allowCustomerEdit) {
    throw new Error("Review editing is currently disabled by admin.");
  }

  const validationErr = validateReviewPayload(
    {
      rating: params.rating,
      reviewTitle: params.reviewTitle,
      reviewText: params.reviewText,
      imagesCount: params.images.length,
      videosCount: params.videos.length,
    },
    params.settings
  );
  if (validationErr) throw new Error(validationErr);

  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<Record<string, unknown>, ProductReview>(
      functions,
      "editCustomerReview"
    );
    const { data } = await fn({
      reviewId: params.reviewId,
      rating: params.rating,
      reviewTitle: params.reviewTitle || "",
      reviewText: params.reviewText || "",
      images: params.images,
      videos: params.videos,
    });
    return data;
  }

  const current = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
  const target = current.find((r) => r.id === params.reviewId);
  if (!target) throw new Error("Review not found.");
  if (target.customerId !== params.user.uid) {
    throw new Error("You can only edit your own review.");
  }

  const updated: ProductReview = {
    ...target,
    rating: params.rating,
    reviewTitle: (params.reviewTitle || "").trim(),
    reviewText: (params.reviewText || "").trim(),
    images: params.images,
    videos: params.videos,
    status: params.settings.requireAdminApproval ? "pending" : target.status,
    updatedAt: new Date().toISOString(),
  };

  writeLocal(
    LOCAL_REVIEWS_KEY,
    current.map((r) => (r.id === updated.id ? updated : r)),
    REVIEWS_EVENT
  );
  return updated;
}

/** Customer: Delete Own Review */
export async function deleteMyReview(
  reviewId: string,
  user: UserProfile,
  settings: ReviewSettings
): Promise<void> {
  if (!settings.allowCustomerDelete) {
    throw new Error("Review deletion is currently disabled by admin.");
  }

  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<{ reviewId: string }, { deleted: boolean }>(
      functions,
      "deleteCustomerReview"
    );
    await fn({ reviewId });
    return;
  }

  const current = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
  const target = current.find((r) => r.id === reviewId);
  if (!target) return;
  if (target.customerId !== user.uid) {
    throw new Error("You can only delete your own review.");
  }
  writeLocal(
    LOCAL_REVIEWS_KEY,
    current.filter((r) => r.id !== reviewId),
    REVIEWS_EVENT
  );
}

/** Toggle Helpful Vote on an Approved Review */
export async function toggleHelpfulVote(
  reviewId: string,
  user: UserProfile | null
): Promise<void> {
  if (!user) throw new Error("Please sign in to mark reviews helpful.");

  if (isFirebaseConfigured && functions) {
    const fn = httpsCallable<{ reviewId: string }, { helpfulCount: number }>(
      functions,
      "toggleReviewHelpful"
    );
    await fn({ reviewId });
    return;
  }

  const current = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);
  const next = current.map((r) => {
    if (r.id !== reviewId) return r;
    const voters = r.helpfulUserIds || [];
    const nextVoters = voters.includes(user.uid)
      ? voters.filter((v) => v !== user.uid)
      : [...voters, user.uid];
    return {
      ...r,
      helpfulUserIds: nextVoters,
      helpfulCount: nextVoters.length,
    };
  });
  writeLocal(LOCAL_REVIEWS_KEY, next, REVIEWS_EVENT);
}

/** Admin: Moderate Review (Approve / Reject / Hide / Edit / Delete / Reply / DeleteReply / ToggleCommunity) */
export async function adminModerateReview(params: {
  reviewId: string;
  action:
    | "approve"
    | "reject"
    | "hide"
    | "edit"
    | "delete"
    | "reply"
    | "deleteReply"
    | "toggleCommunity";
  rating?: number;
  reviewTitle?: string;
  reviewText?: string;
  responseText?: string;
  featuredInCommunity?: boolean;
  adminId?: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const statusMap: Record<string, ReviewStatus | undefined> = {
    approve: "approved",
    reject: "rejected",
    hide: "hidden",
  };

  if (isFirebaseConfigured && db) {
    const ref = doc(db, "product_reviews", params.reviewId);

    if (params.action === "delete") {
      await deleteDoc(ref);
      return;
    }

    const mappedStatus = statusMap[params.action];
    if (mappedStatus) {
      const updatePayload: Record<string, unknown> = {
        status: mappedStatus,
        updatedAt: now,
      };
      if (mappedStatus !== "approved") {
        updatePayload.featuredInCommunity = false;
      }
      await setDoc(ref, updatePayload, { merge: true });
      return;
    }

    if (params.action === "toggleCommunity") {
      const featured = Boolean(params.featuredInCommunity);
      const updatePayload: Record<string, unknown> = {
        featuredInCommunity: featured,
        updatedAt: now,
      };
      if (featured) {
        updatePayload.status = "approved";
      }
      await setDoc(ref, updatePayload, { merge: true });
      return;
    }

    if (params.action === "edit") {
      const updatePayload: Record<string, unknown> = { updatedAt: now };
      if (params.rating !== undefined) updatePayload.rating = params.rating;
      if (params.reviewTitle !== undefined)
        updatePayload.reviewTitle = params.reviewTitle;
      if (params.reviewText !== undefined)
        updatePayload.reviewText = params.reviewText;
      await setDoc(ref, updatePayload, { merge: true });
      return;
    }

    if (params.action === "reply") {
      const existingSnap = await getDoc(ref);
      const existingData = existingSnap.exists()
        ? (existingSnap.data() as Partial<ProductReview>)
        : {};
      await setDoc(
        ref,
        {
          adminResponse: {
            text: (params.responseText || "").trim(),
            adminId: params.adminId || "admin",
            adminName: "WildBeaver Store",
            createdAt: existingData.adminResponse?.createdAt || now,
            updatedAt: now,
          },
          updatedAt: now,
        },
        { merge: true }
      );
      return;
    }

    if (params.action === "deleteReply") {
      await setDoc(ref, { adminResponse: null, updatedAt: now }, { merge: true });
      return;
    }
    return;
  }

  const current = readLocal<ProductReview[]>(LOCAL_REVIEWS_KEY, []);

  if (params.action === "delete") {
    writeLocal(
      LOCAL_REVIEWS_KEY,
      current.filter((r) => r.id !== params.reviewId),
      REVIEWS_EVENT
    );
    return;
  }

  const next = current.map((r) => {
    if (r.id !== params.reviewId) return r;
    const mappedStatus = statusMap[params.action];
    if (mappedStatus) {
      return {
        ...r,
        status: mappedStatus,
        featuredInCommunity:
          mappedStatus === "approved" ? r.featuredInCommunity : false,
        updatedAt: now,
      };
    }
    if (params.action === "toggleCommunity") {
      const featured = Boolean(params.featuredInCommunity);
      return {
        ...r,
        featuredInCommunity: featured,
        status: featured ? ("approved" as ReviewStatus) : r.status,
        updatedAt: now,
      };
    }
    if (params.action === "edit") {
      return {
        ...r,
        rating: params.rating ?? r.rating,
        reviewTitle: params.reviewTitle ?? r.reviewTitle,
        reviewText: params.reviewText ?? r.reviewText,
        updatedAt: now,
      };
    }
    if (params.action === "reply") {
      return {
        ...r,
        adminResponse: {
          text: (params.responseText || "").trim(),
          adminId: params.adminId || "admin",
          adminName: "WildBeaver Store",
          createdAt: r.adminResponse?.createdAt || now,
          updatedAt: now,
        },
        updatedAt: now,
      };
    }
    if (params.action === "deleteReply") {
      return { ...r, adminResponse: null, updatedAt: now };
    }
    return r;
  });

  writeLocal(LOCAL_REVIEWS_KEY, next, REVIEWS_EVENT);
}
