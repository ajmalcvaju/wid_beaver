import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./client";
import {
  DEFAULT_STORE_SETTINGS,
  SEED_COUPONS,
  SEED_PRODUCTS,
  SEED_REVIEWS,
} from "@/data/seed";
import type {
  Address,
  CartItem,
  Coupon,
  Order,
  OrderStatus,
  Product,
  Review,
  StoreSettings,
  UserProfile,
} from "@/types/ecommerce";

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  createdAt: string;
  read?: boolean;
}

const LOCAL_PRODUCTS_KEY = "wb_products_v1";
const LOCAL_ORDERS_KEY = "wb_orders_v1";
const LOCAL_COUPONS_KEY = "wb_coupons_v1";
const LOCAL_REVIEWS_KEY = "wb_reviews_v1";
const LOCAL_SETTINGS_KEY = "wb_settings_v1";
const LOCAL_MESSAGES_KEY = "wb_messages_v1";

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

/** Real-time subscription to products (falls back to local/seed when Firebase not configured) */
export function subscribeProducts(onUpdate: (products: Product[]) => void): Unsubscribe {
  if (isFirebaseConfigured && db) {
    return onSnapshot(
      collection(db, "products"),
      (snap) => {
        if (!snap.empty) {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, "id">) }))
            .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
          onUpdate(list);
        } else {
          onUpdate(readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS));
        }
      },
      () => {
        onUpdate(readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS));
      }
    );
  }
  onUpdate(readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS));
  return () => {};
}

/** Real-time subscription to storefront settings (hero video, headline, announcement, COD) */
export function subscribeStoreSettings(
  onUpdate: (settings: StoreSettings) => void
): Unsubscribe {
  if (isFirebaseConfigured && db) {
    return onSnapshot(
      doc(db, "settings", "storefront"),
      (snap) => {
        if (snap.exists()) {
          onUpdate({
            ...DEFAULT_STORE_SETTINGS,
            ...(snap.data() as Partial<StoreSettings>),
          });
        } else {
          onUpdate(readLocal<StoreSettings>(LOCAL_SETTINGS_KEY, DEFAULT_STORE_SETTINGS));
        }
      },
      () => {
        onUpdate(readLocal<StoreSettings>(LOCAL_SETTINGS_KEY, DEFAULT_STORE_SETTINGS));
      }
    );
  }
  onUpdate(readLocal<StoreSettings>(LOCAL_SETTINGS_KEY, DEFAULT_STORE_SETTINGS));
  return () => {};
}

export async function fetchProducts(): Promise<Product[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, "products"));
      if (!snap.empty) {
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, "id">) }));
      }
    } catch {
      // fallback
    }
  }
  return readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS);
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  const all = await fetchProducts();
  return all.find((p) => p.slug === slug) ?? null;
}

export async function saveProduct(product: Product): Promise<void> {
  const payload = { ...product, updatedAt: new Date().toISOString() };
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "products", product.id), payload);
  }
  const current = readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS);
  const exists = current.some((p) => p.id === product.id);
  const next = exists
    ? current.map((p) => (p.id === product.id ? payload : p))
    : [payload, ...current];
  writeLocal(LOCAL_PRODUCTS_KEY, next);
}

export async function removeProduct(productId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, "products", productId));
  }
  const current = readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS);
  writeLocal(
    LOCAL_PRODUCTS_KEY,
    current.filter((p) => p.id !== productId)
  );
}

/** Decrement product variant inventory when an order is placed */
export async function decrementInventoryForItems(items: CartItem[]): Promise<void> {
  const products = await fetchProducts();
  for (const item of items) {
    const prod = products.find((p) => p.id === item.productId);
    if (!prod) continue;
    const updatedVariants = prod.variants.map((v) =>
      v.id === item.variantId
        ? { ...v, inventory: Math.max(0, v.inventory - item.quantity) }
        : v
    );
    try {
      await saveProduct({ ...prod, variants: updatedVariants });
    } catch {
      // Non-admin customers may not have write permission to products under strict rules;
      // inventory sync can be finalized server-side or by admin fulfillment.
    }
  }
}

export async function fetchOrders(userId?: string): Promise<Order[]> {
  if (isFirebaseConfigured && db) {
    try {
      const ref = collection(db, "orders");
      const q = userId
        ? query(ref, where("userId", "==", userId), orderBy("createdAt", "desc"))
        : query(ref, orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, "id">) }));
    } catch {
      // fallback
    }
  }
  const all = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  return userId ? all.filter((o) => o.userId === userId) : all;
}

export async function fetchOrderByNumber(orderNumber: string): Promise<Order | null> {
  const normalized = orderNumber.trim().toUpperCase();
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "orders"),
        where("orderNumber", "==", normalized)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const d = snap.docs[0];
        return { id: d.id, ...(d.data() as Omit<Order, "id">) };
      }
    } catch {
      // fallback
    }
  }
  const all = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  return all.find((o) => o.orderNumber.toUpperCase() === normalized) ?? null;
}

export async function createOrder(order: Order): Promise<Order> {
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "orders", order.id), order);
  }
  const current = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  writeLocal(LOCAL_ORDERS_KEY, [order, ...current]);
  await decrementInventoryForItems(order.items);
  return order;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  trackingNumber?: string
): Promise<void> {
  const updatedAt = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, "orders", orderId), {
      status,
      ...(trackingNumber !== undefined ? { trackingNumber } : {}),
      updatedAt,
    });
  }
  const current = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  writeLocal(
    LOCAL_ORDERS_KEY,
    current.map((o) =>
      o.id === orderId
        ? {
            ...o,
            status,
            ...(trackingNumber !== undefined ? { trackingNumber } : {}),
            updatedAt,
          }
        : o
    )
  );
}

export async function fetchCoupons(): Promise<Coupon[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, "coupons"));
      if (!snap.empty) {
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, "id">) }));
      }
    } catch {
      // fallback
    }
  }
  return readLocal<Coupon[]>(LOCAL_COUPONS_KEY, SEED_COUPONS);
}

export async function saveCoupon(coupon: Coupon): Promise<void> {
  const cleanCoupon = JSON.parse(JSON.stringify(coupon)) as Coupon;
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "coupons", cleanCoupon.id), cleanCoupon);
  }
  const current = readLocal<Coupon[]>(LOCAL_COUPONS_KEY, SEED_COUPONS);
  const exists = current.some((c) => c.id === cleanCoupon.id);
  writeLocal(
    LOCAL_COUPONS_KEY,
    exists
      ? current.map((c) => (c.id === cleanCoupon.id ? cleanCoupon : c))
      : [cleanCoupon, ...current]
  );
}

export async function deleteCoupon(couponId: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, "coupons", couponId));
  }
  const current = readLocal<Coupon[]>(LOCAL_COUPONS_KEY, SEED_COUPONS);
  writeLocal(
    LOCAL_COUPONS_KEY,
    current.filter((c) => c.id !== couponId)
  );
}

export async function fetchReviewsForProduct(productId: string): Promise<Review[]> {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "reviews"),
        where("productId", "==", productId)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        return snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Review, "id">) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }
    } catch {
      // fallback
    }
  }
  const all = readLocal<Review[]>(LOCAL_REVIEWS_KEY, SEED_REVIEWS);
  return all.filter((r) => r.productId === productId);
}

export async function addProductReview(review: Review): Promise<Review> {
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "reviews", review.id), review);
  }
  const all = readLocal<Review[]>(LOCAL_REVIEWS_KEY, SEED_REVIEWS);
  writeLocal(LOCAL_REVIEWS_KEY, [review, ...all]);
  return review;
}

export async function fetchStoreSettings(): Promise<StoreSettings> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "settings", "storefront"));
      if (snap.exists()) {
        return { ...DEFAULT_STORE_SETTINGS, ...(snap.data() as Partial<StoreSettings>) };
      }
    } catch {
      // fallback
    }
  }
  return readLocal<StoreSettings>(LOCAL_SETTINGS_KEY, DEFAULT_STORE_SETTINGS);
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "settings", "storefront"), settings, { merge: true });
  }
  writeLocal(LOCAL_SETTINGS_KEY, settings);
}

export async function subscribeNewsletter(email: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    const id = email.toLowerCase().replace(/[^a-z0-9]/g, "_");
    await setDoc(doc(db, "newsletter", id), {
      email: email.toLowerCase(),
      subscribedAt: new Date().toISOString(),
    });
  }
}

export async function submitContactMessage(
  name: string,
  email: string,
  message: string
): Promise<ContactMessage> {
  const payload: ContactMessage = {
    id: `msg-${Date.now()}`,
    name,
    email,
    message,
    createdAt: new Date().toISOString(),
    read: false,
  };
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "messages", payload.id), payload);
  }
  const all = readLocal<ContactMessage[]>(LOCAL_MESSAGES_KEY, []);
  writeLocal(LOCAL_MESSAGES_KEY, [payload, ...all]);
  return payload;
}

export async function fetchContactMessages(): Promise<ContactMessage[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(
        query(collection(db, "messages"), orderBy("createdAt", "desc"))
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ContactMessage, "id">),
      }));
    } catch {
      // fallback
    }
  }
  return readLocal<ContactMessage[]>(LOCAL_MESSAGES_KEY, []);
}

/** Sync signed-in user's cart & wishlist with Firestore */
export async function syncUserCart(uid: string, items: CartItem[]): Promise<void> {
  if (isFirebaseConfigured && db) {
    await setDoc(
      doc(db, "carts", uid),
      { items, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  }
}

export async function fetchUserCart(uid: string): Promise<CartItem[] | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "carts", uid));
      if (snap.exists()) {
        return (snap.data().items as CartItem[]) || [];
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function syncUserWishlist(uid: string, productIds: string[]): Promise<void> {
  if (isFirebaseConfigured && db) {
    await setDoc(
      doc(db, "wishlists", uid),
      { productIds, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  }
}

export async function fetchUserWishlist(uid: string): Promise<string[] | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "wishlists", uid));
      if (snap.exists()) {
        return (snap.data().productIds as string[]) || [];
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "users", profile.uid), profile, { merge: true });
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (snap.exists()) {
        return snap.data() as UserProfile;
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export async function saveUserAddresses(uid: string, addresses: Address[]): Promise<void> {
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "users", uid), { addresses }, { merge: true });
  }
}

/** One-click seed of all WildBeaver catalog products, coupons, reviews, and settings to Firestore */
export async function seedFirestoreDatabase(): Promise<{
  products: number;
  coupons: number;
  reviews: number;
}> {
  if (!isFirebaseConfigured || !db) {
    throw new Error("Firebase is not configured yet. Add your Firebase keys to .env.local first.");
  }
  for (const product of SEED_PRODUCTS) {
    await setDoc(doc(db, "products", product.id), product);
  }
  for (const coupon of SEED_COUPONS) {
    await setDoc(doc(db, "coupons", coupon.id), coupon);
  }
  for (const review of SEED_REVIEWS) {
    await setDoc(doc(db, "reviews", review.id), review);
  }
  await setDoc(doc(db, "settings", "storefront"), DEFAULT_STORE_SETTINGS);

  return {
    products: SEED_PRODUCTS.length,
    coupons: SEED_COUPONS.length,
    reviews: SEED_REVIEWS.length,
  };
}
