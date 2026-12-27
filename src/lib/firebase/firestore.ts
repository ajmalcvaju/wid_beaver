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
  limit,
  startAfter,
  onSnapshot,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./client";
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

// Lightweight in-memory TTL + in-flight request deduplication cache
const MEM_CACHE_TTL_MS = 30_000;
const memCache = new Map<string, { data: unknown; expiresAt: number }>();
const inflight = new Map<string, Promise<unknown>>();

function getMem<T>(key: string): T | null {
  const entry = memCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setMem<T>(key: string, data: T, ttlMs = MEM_CACHE_TTL_MS): void {
  memCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function invalidateMem(prefix: string): void {
  for (const key of memCache.keys()) {
    if (key.startsWith(prefix)) memCache.delete(key);
  }
}

async function dedupeFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = MEM_CACHE_TTL_MS
): Promise<T> {
  const cached = getMem<T>(key);
  if (cached !== null) return cached;
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = fetcher()
    .then((result) => {
      setMem(key, result, ttlMs);
      inflight.delete(key);
      return result;
    })
    .catch((err) => {
      inflight.delete(key);
      throw err;
    });
  inflight.set(key, promise);
  return promise;
}

export function getCachedProducts(): Product[] {
  return readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS);
}

export function getCachedStoreSettings(): StoreSettings {
  return readLocal<StoreSettings>(LOCAL_SETTINGS_KEY, DEFAULT_STORE_SETTINGS);
}

export function getCachedCoupons(): Coupon[] {
  return readLocal<Coupon[]>(LOCAL_COUPONS_KEY, SEED_COUPONS);
}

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

/** Real-time subscription to products from Firestore */
export function subscribeProducts(onUpdate: (products: Product[]) => void): Unsubscribe {
  if (isFirebaseConfigured && db) {
    return onSnapshot(
      collection(db, "products"),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, "id">) }))
          .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        setMem("products:all", list);
        writeLocal(LOCAL_PRODUCTS_KEY, list);
        onUpdate(list);
      },
      () => {
        onUpdate(readLocal<Product[]>(LOCAL_PRODUCTS_KEY, []));
      }
    );
  }
  onUpdate(readLocal<Product[]>(LOCAL_PRODUCTS_KEY, []));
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
          const merged: StoreSettings = {
            ...DEFAULT_STORE_SETTINGS,
            ...(snap.data() as Partial<StoreSettings>),
          };
          setMem("settings:storefront", merged);
          writeLocal(LOCAL_SETTINGS_KEY, merged);
          onUpdate(merged);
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
  return dedupeFetch("products:all", async () => {
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, "products"));
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Product, "id">) }))
          .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
        writeLocal(LOCAL_PRODUCTS_KEY, list);
        return list;
      } catch {
        // fallback
      }
    }
    return readLocal<Product[]>(LOCAL_PRODUCTS_KEY, []);
  });
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  // Check already-cached products list in memory first (0ms, 0 Firestore reads!)
  const cachedAll = getMem<Product[]>("products:all");
  if (cachedAll) {
    const found = cachedAll.find((p) => p.slug === slug);
    if (found) return found;
  }

  return dedupeFetch(`products:slug:${slug}`, async () => {
    if (isFirebaseConfigured && db) {
      try {
        const q = query(
          collection(db, "products"),
          where("slug", "==", slug),
          limit(1)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const d = snap.docs[0];
          return { id: d.id, ...(d.data() as Omit<Product, "id">) };
        }
      } catch {
        // fallback below
      }
    }
    const local = readLocal<Product[]>(LOCAL_PRODUCTS_KEY, SEED_PRODUCTS);
    return local.find((p) => p.slug === slug) ?? null;
  });
}

export async function saveProduct(product: Product): Promise<void> {
  const payload = { ...product, updatedAt: new Date().toISOString() };
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "products", product.id), payload);
  }
  invalidateMem("products:");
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
  invalidateMem("products:");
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

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot | DocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchOrdersPage(
  pageSize = 25,
  cursor: QueryDocumentSnapshot | DocumentSnapshot | null = null,
  userId?: string
): Promise<PaginatedResult<Order>> {
  if (isFirebaseConfigured && db) {
    try {
      const ref = collection(db, "orders");
      const constraints = [
        ...(userId ? [where("userId", "==", userId)] : []),
        orderBy("createdAt", "desc"),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(pageSize + 1),
      ];
      const snap = await getDocs(query(ref, ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      return {
        items: pageDocs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, "id">) })),
        lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
        hasMore,
      };
    } catch {
      // fallback below
    }
  }
  const all = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  const filtered = userId ? all.filter((o) => o.userId === userId) : all;
  return { items: filtered.slice(0, pageSize), lastDoc: null, hasMore: false };
}

export async function fetchOrders(userId?: string): Promise<Order[]> {
  const cacheKey = userId ? `orders:user:${userId}` : "orders:all";
  return dedupeFetch(
    cacheKey,
    async () => {
      if (isFirebaseConfigured && db) {
        try {
          const ref = collection(db, "orders");
          const q = userId
            ? query(ref, where("userId", "==", userId), limit(50))
            : query(ref, orderBy("createdAt", "desc"), limit(100));
          const snap = await getDocs(q);
          const rows = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Order, "id">),
          }));
          return rows.sort((a, b) =>
            (b.createdAt || "").localeCompare(a.createdAt || "")
          );
        } catch {
          // fallback
        }
      }
      const all = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
      return userId ? all.filter((o) => o.userId === userId) : all;
    },
    15_000
  );
}

export async function fetchOrderByNumber(orderNumber: string): Promise<Order | null> {
  const normalized = orderNumber.trim().toUpperCase();
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "orders"),
        where("orderNumber", "==", normalized),
        limit(1)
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
  invalidateMem("orders:");
  const current = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
  writeLocal(LOCAL_ORDERS_KEY, [order, ...current]);

  // Server-side atomic stock deduction (works for all customers under strict Firestore rules)
  if (isFirebaseConfigured && auth?.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      await fetch("/api/orders/inventory-sync/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderId: order.id,
          action: "deduct",
          reason: `Order ${order.orderNumber} placed (${order.paymentMethod.toUpperCase()})`,
        }),
      });
    } catch {
      await decrementInventoryForItems(order.items);
    }
  } else {
    await decrementInventoryForItems(order.items);
  }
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
  invalidateMem("orders:");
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
  return dedupeFetch("coupons:all", async () => {
    if (isFirebaseConfigured && db) {
      try {
        const snap = await getDocs(collection(db, "coupons"));
        if (!snap.empty) {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Coupon, "id">),
          }));
          writeLocal(LOCAL_COUPONS_KEY, list);
          return list;
        }
      } catch {
        // fallback
      }
    }
    return readLocal<Coupon[]>(LOCAL_COUPONS_KEY, SEED_COUPONS);
  });
}

export async function saveCoupon(coupon: Coupon): Promise<void> {
  const cleanCoupon = JSON.parse(JSON.stringify(coupon)) as Coupon;
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "coupons", cleanCoupon.id), cleanCoupon);
  }
  invalidateMem("coupons:");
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
  invalidateMem("coupons:");
  const current = readLocal<Coupon[]>(LOCAL_COUPONS_KEY, SEED_COUPONS);
  writeLocal(
    LOCAL_COUPONS_KEY,
    current.filter((c) => c.id !== couponId)
  );
}

export async function fetchReviewsForProduct(productId: string): Promise<Review[]> {
  return dedupeFetch(
    `reviews:product:${productId}`,
    async () => {
      if (isFirebaseConfigured && db) {
        try {
          const q = query(
            collection(db, "reviews"),
            where("productId", "==", productId),
            limit(50)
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
    },
    30_000
  );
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
  const cleanSettings = JSON.parse(JSON.stringify(settings)) as StoreSettings;
  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "settings", "storefront"), cleanSettings, { merge: true });
  }
  invalidateMem("settings:");
  writeLocal(LOCAL_SETTINGS_KEY, cleanSettings);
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

export async function fetchContactMessages(pageSize = 50): Promise<ContactMessage[]> {
  return dedupeFetch(
    `messages:latest:${pageSize}`,
    async () => {
      if (isFirebaseConfigured && db) {
        try {
          const snap = await getDocs(
            query(
              collection(db, "messages"),
              orderBy("createdAt", "desc"),
              limit(pageSize)
            )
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
    },
    15_000
  );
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
