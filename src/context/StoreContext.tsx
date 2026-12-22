"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
} from "firebase/auth";
import { auth, isFirebaseConfigured } from "@/lib/firebase/client";
import {
  fetchCoupons,
  fetchUserCart,
  fetchUserProfile,
  fetchUserWishlist,
  getCachedCoupons,
  getCachedProducts,
  getCachedStoreSettings,
  saveUserProfile,
  subscribeProducts,
  subscribeStoreSettings,
  syncUserCart,
  syncUserWishlist,
} from "@/lib/firebase/firestore";
import {
  DEFAULT_STORE_SETTINGS,
  SEED_COUPONS,
  SEED_PRODUCTS,
} from "@/data/seed";
import { getCachedBanners, subscribeBanners } from "@/lib/firebase/banners";
import type { Banner } from "@/types/banner";
import type {
  CartItem,
  Coupon,
  Product,
  StoreSettings,
  TeeSize,
  UserProfile,
} from "@/types/ecommerce";

interface StoreContextValue {
  products: Product[];
  banners: Banner[];
  coupons: Coupon[];
  settings: StoreSettings;
  refreshCoupons: () => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  wishlist: string[];
  isCartOpen: boolean;
  isSearchOpen: boolean;
  user: UserProfile | null;
  authLoading: boolean;
  openCart: () => void;
  closeCart: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  addToCart: (
    product: Product,
    size?: TeeSize,
    quantity?: number,
    color?: string
  ) => void;
  removeFromCart: (variantId: string) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInWithWhatsAppSession: (
    customToken?: string,
    profile?: UserProfile
  ) => Promise<void>;
  updateLocalUser: (profile: UserProfile) => void;
  signOut: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_KEY = "wb_cart_v1";
const WISHLIST_KEY = "wb_wishlist_v1";
const DEMO_USER_KEY = "wb_demo_user_v1";

function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return (
    lower === "admin@wildbeaver.in" ||
    lower === "support@wildbeaver.in" ||
    lower.includes("admin")
  );
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>(SEED_COUPONS);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const refreshCoupons = useCallback(async () => {
    const list = await fetchCoupons();
    setCoupons(list);
  }, []);

  // Instant local cache hydration + live Firestore subscriptions (stale-while-revalidate)
  useEffect(() => {
    const cachedProducts = getCachedProducts();
    if (cachedProducts.length > 0) setProducts(cachedProducts);
    const cachedBanners = getCachedBanners();
    if (cachedBanners.length > 0) setBanners(cachedBanners);
    setSettings(getCachedStoreSettings());
    const cachedCoupons = getCachedCoupons();
    if (cachedCoupons.length > 0) setCoupons(cachedCoupons);

    const unsubProducts = subscribeProducts((liveProducts) => {
      if (liveProducts.length > 0) setProducts(liveProducts);
    });
    const unsubBanners = subscribeBanners((liveBanners) => {
      setBanners(liveBanners);
    });
    const unsubSettings = subscribeStoreSettings((liveSettings) => {
      setSettings(liveSettings);
    });
    refreshCoupons();

    return () => {
      unsubProducts();
      unsubBanners();
      unsubSettings();
    };
  }, [refreshCoupons]);

  // Hydrate cart & wishlist from localStorage
  useEffect(() => {
    try {
      const savedCart = localStorage.getItem(CART_KEY);
      if (savedCart) setCart(JSON.parse(savedCart));
      const savedWishlist = localStorage.getItem(WISHLIST_KEY);
      if (savedWishlist) setWishlist(JSON.parse(savedWishlist));
    } catch {
      // ignore
    }
    setHydrated(true);
  }, []);

  // Persist cart to localStorage immediately + debounced Firestore sync (if signed in)
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore
    }
    if (!user || !isFirebaseConfigured) return;
    const timer = setTimeout(() => {
      syncUserCart(user.uid, cart).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [cart, hydrated, user]);

  // Persist wishlist to localStorage immediately + debounced Firestore sync (if signed in)
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
    if (!user || !isFirebaseConfigured) return;
    const timer = setTimeout(() => {
      syncUserWishlist(user.uid, wishlist).catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [wishlist, hydrated, user]);

  // Auth listener (parallel profile + cart + wishlist fetch to eliminate waterfall)
  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsub = onAuthStateChanged(auth, async (fbUser) => {
        if (fbUser) {
          const [existingProfile, cloudCart, cloudWishlist] = await Promise.all([
            fetchUserProfile(fbUser.uid),
            fetchUserCart(fbUser.uid),
            fetchUserWishlist(fbUser.uid),
          ]);
          const role =
            existingProfile?.role === "admin" || isAdminEmail(fbUser.email)
              ? "admin"
              : "customer";

          const profile: UserProfile = {
            uid: fbUser.uid,
            email: fbUser.email || "",
            displayName:
              fbUser.displayName ||
              existingProfile?.displayName ||
              fbUser.email?.split("@")[0] ||
              "Member",
            phone: existingProfile?.phone,
            role,
            addresses: existingProfile?.addresses || [],
            createdAt:
              existingProfile?.createdAt ||
              fbUser.metadata.creationTime ||
              new Date().toISOString(),
          };
          setUser(profile);

          if (cloudCart && cloudCart.length > 0) setCart(cloudCart);
          if (cloudWishlist && cloudWishlist.length > 0) setWishlist(cloudWishlist);
        } else {
          setUser(null);
        }
        setAuthLoading(false);
      });
      return () => unsub();
    }

    try {
      const savedUser = localStorage.getItem(DEMO_USER_KEY);
      if (savedUser) setUser(JSON.parse(savedUser));
    } catch {
      // ignore
    }
    setAuthLoading(false);
  }, []);

  const addToCart = useCallback(
    (product: Product, size: TeeSize = "L", quantity = 1, color?: string) => {
      const variant =
        (color
          ? product.variants.find((v) => v.size === size && v.color === color)
          : undefined) ||
        product.variants.find((v) => v.size === size) ||
        product.variants[0];
      if (!variant) return;

      setCart((prev) => {
        const existing = prev.find((i) => i.variantId === variant.id);
        if (existing) {
          return prev.map((i) =>
            i.variantId === variant.id
              ? { ...i, quantity: i.quantity + quantity }
              : i
          );
        }
        const colorSpecificImg =
          product.colorImages?.[variant.color]?.[0] ||
          Object.entries(product.colorImages || {}).find(
            ([k]) => k.toLowerCase() === (variant.color || "").toLowerCase()
          )?.[1]?.[0];

        return [
          ...prev,
          {
            productId: product.id,
            slug: product.slug,
            name: product.name,
            subtitle: product.subtitle,
            image: colorSpecificImg || product.images[0],
            variantId: variant.id,
            size: variant.size,
            color: variant.color,
            sku: variant.sku,
            price: variant.price,
            quantity,
          },
        ];
      });
      setIsCartOpen(true);
    },
    []
  );

  const removeFromCart = useCallback((variantId: string) => {
    setCart((prev) => prev.filter((i) => i.variantId !== variantId));
  }, []);

  const updateQuantity = useCallback((variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.variantId !== variantId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.variantId === variantId ? { ...i, quantity } : i))
    );
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback((productId: string) => {
    setWishlist((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }, []);

  const isWishlisted = useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist]
  );

  const signIn = useCallback(async (email: string, password: string) => {
    if (isFirebaseConfigured && auth) {
      await signInWithEmailAndPassword(auth, email, password);
      return;
    }
    const demoUser: UserProfile = {
      uid: `demo-${email.toLowerCase()}`,
      email: email.toLowerCase(),
      displayName: email.split("@")[0],
      role: isAdminEmail(email) ? "admin" : "customer",
      addresses: [],
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
    setUser(demoUser);
  }, []);

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      if (isFirebaseConfigured && auth) {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: name });
        await saveUserProfile({
          uid: cred.user.uid,
          email: email.toLowerCase(),
          displayName: name,
          role: "customer",
          addresses: [],
          createdAt: new Date().toISOString(),
        });
        return;
      }
      const demoUser: UserProfile = {
        uid: `demo-${Date.now()}`,
        email: email.toLowerCase(),
        displayName: name,
        role: isAdminEmail(email) ? "admin" : "customer",
        addresses: [],
        createdAt: new Date().toISOString(),
      };
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
    },
    []
  );

  const signInWithWhatsAppSession = useCallback(
    async (customToken?: string, profile?: UserProfile) => {
      if (isFirebaseConfigured && auth && customToken) {
        await signInWithCustomToken(auth, customToken);
        return;
      }
      if (profile) {
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(profile));
        setUser(profile);
      }
    },
    []
  );

  const updateLocalUser = useCallback((profile: UserProfile) => {
    setUser(profile);
    if (!isFirebaseConfigured) {
      try {
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(profile));
      } catch {
        // ignore
      }
    }
  }, []);

  const signOut = useCallback(async () => {
    if (isFirebaseConfigured && auth) {
      await firebaseSignOut(auth);
      return;
    }
    localStorage.removeItem(DEMO_USER_KEY);
    setUser(null);
  }, []);

  const openCart = useCallback(() => setIsCartOpen(true), []);
  const closeCart = useCallback(() => setIsCartOpen(false), []);
  const openSearch = useCallback(() => setIsSearchOpen(true), []);
  const closeSearch = useCallback(() => setIsSearchOpen(false), []);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      products,
      banners,
      coupons,
      settings,
      refreshCoupons,
      cart,
      cartCount,
      cartSubtotal,
      wishlist,
      isCartOpen,
      isSearchOpen,
      user,
      authLoading,
      openCart,
      closeCart,
      openSearch,
      closeSearch,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      toggleWishlist,
      isWishlisted,
      signIn,
      signUp,
      signInWithWhatsAppSession,
      updateLocalUser,
      signOut,
    }),
    [
      products,
      banners,
      coupons,
      settings,
      refreshCoupons,
      cart,
      cartCount,
      cartSubtotal,
      wishlist,
      isCartOpen,
      isSearchOpen,
      user,
      authLoading,
      openCart,
      closeCart,
      openSearch,
      closeSearch,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      toggleWishlist,
      isWishlisted,
      signIn,
      signUp,
      signInWithWhatsAppSession,
      updateLocalUser,
      signOut,
    ]
  );

  return (
    <StoreContext.Provider value={contextValue}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return ctx;
}
