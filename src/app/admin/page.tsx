"use client";

import React, { useEffect, useRef, useState } from "react";
import type { DocumentSnapshot, QueryDocumentSnapshot } from "firebase/firestore";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  LayoutDashboard,
  LayoutGrid,
  Package,
  ShoppingCart,
  Tag,
  Video,
  Plus,
  Trash2,
  Upload,
  Check,
  ShieldAlert,
  Pencil,
  Mail,
  Database,
  X,
  Image as ImageIcon,
  Star,
  SlidersHorizontal,
  Users,
  CreditCard,
  ClipboardList,
  MessageSquare,
  Wallet,
  Boxes,
  RotateCcw,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  Loader2,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { ColorImagesEditor } from "@/components/admin/products/ColorImagesEditor";

const panelLoading = () => (
  <div className="bg-white rounded-[8px] border border-[#E5DDD3] p-10 text-center text-[12px] text-[#6B5F56]">
    Loading module...
  </div>
);

const BannerManagementPanel = dynamic(
  () =>
    import("@/components/admin/banners/BannerManagementPanel").then(
      (mod) => mod.BannerManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const ProductReviewsPanel = dynamic(
  () =>
    import("@/components/admin/reviews/ProductReviewsPanel").then(
      (mod) => mod.ProductReviewsPanel
    ),
  { ssr: false, loading: panelLoading }
);
const ReviewSettingsPanel = dynamic(
  () =>
    import("@/components/admin/reviews/ReviewSettingsPanel").then(
      (mod) => mod.ReviewSettingsPanel
    ),
  { ssr: false, loading: panelLoading }
);
const CustomerManagementPanel = dynamic(
  () =>
    import("@/components/admin/customers/CustomerManagementPanel").then(
      (mod) => mod.CustomerManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const OrderManagementPanel = dynamic(
  () =>
    import("@/components/admin/orders/OrderManagementPanel").then(
      (mod) => mod.OrderManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const PaymentManagementPanel = dynamic(
  () =>
    import("@/components/admin/payments/PaymentManagementPanel").then(
      (mod) => mod.PaymentManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const AdminAuditLogPanel = dynamic(
  () =>
    import("@/components/admin/audit/AdminAuditLogPanel").then(
      (mod) => mod.AdminAuditLogPanel
    ),
  { ssr: false, loading: panelLoading }
);
const WhatsAppPromoPanel = dynamic(
  () =>
    import("@/components/admin/marketing/WhatsAppPromoPanel").then(
      (mod) => mod.WhatsAppPromoPanel
    ),
  { ssr: false, loading: panelLoading }
);
const WhatsAppBillingPanel = dynamic(
  () =>
    import("@/components/admin/marketing/WhatsAppBillingPanel").then(
      (mod) => mod.WhatsAppBillingPanel
    ),
  { ssr: false, loading: panelLoading }
);
const InventoryManagementPanel = dynamic(
  () =>
    import("@/components/admin/inventory/InventoryManagementPanel").then(
      (mod) => mod.InventoryManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const ReturnsManagementPanel = dynamic(
  () =>
    import("@/components/admin/returns/ReturnsManagementPanel").then(
      (mod) => mod.ReturnsManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const AdminOverviewPanel = dynamic(
  () =>
    import("@/components/admin/overview/AdminOverviewPanel").then(
      (mod) => mod.AdminOverviewPanel
    ),
  { ssr: false, loading: panelLoading }
);
const CouponManagementPanel = dynamic(
  () =>
    import("@/components/admin/coupons/CouponManagementPanel").then(
      (mod) => mod.CouponManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
const CategoryManagementPanel = dynamic(
  () =>
    import("@/components/admin/categories/CategoryManagementPanel").then(
      (mod) => mod.CategoryManagementPanel
    ),
  { ssr: false, loading: panelLoading }
);
import {
  fetchAuditLogsPage,
  fetchCustomersPage,
} from "@/lib/firebase/customers";
import { fetchPaymentsPage } from "@/lib/firebase/payments";
import {
  fetchProducts,
  saveProduct,
  removeProduct,
  fetchOrdersPage,
  updateOrderStatus,
  fetchCoupons,
  saveCoupon,
  deleteCoupon,
  fetchStoreSettings,
  saveStoreSettings,
  fetchContactMessages,
  seedFirestoreDatabase,
  type ContactMessage,
} from "@/lib/firebase/firestore";
import { uploadMediaAsset } from "@/lib/firebase/storage";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import { formatPrice } from "@/lib/format";
import {
  DEFAULT_PRODUCT_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
} from "@/data/seed";
import type {
  AdminAuditLog,
  Coupon,
  Order,
  OrderStatus,
  PaymentRecord,
  Product,
  ProductCategoryOption,
  StoreSettings,
  TeeSize,
  UserProfile,
} from "@/types/ecommerce";

type TabId =
  | "overview"
  | "products"
  | "categories"
  | "banners"
  | "customers"
  | "orders"
  | "returns"
  | "inventory"
  | "payments"
  | "reviews"
  | "review-settings"
  | "coupons"
  | "whatsapp-promos"
  | "whatsapp-billing"
  | "messages"
  | "audit"
  | "storefront";

const ALL_SIZES: TeeSize[] = ["S", "M", "L", "XL"];

export default function AdminDashboardPage() {
  const {
    user,
    signIn,
    signOut,
    refreshCoupons,
    banners,
    products: liveProducts,
    coupons: liveCoupons,
    settings: liveSettings,
  } = useStore();
  const [tab, setTab] = useState<TabId>("overview");
  const [products, setProducts] = useState<Product[]>(liveProducts);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>(liveCoupons);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(liveSettings);
  const [toast, setToast] = useState("");
  const [seeding, setSeeding] = useState(false);

  // Firestore cursor-based pagination state
  const [ordersCursor, setOrdersCursor] = useState<QueryDocumentSnapshot | DocumentSnapshot | null>(null);
  const [ordersHasMore, setOrdersHasMore] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);

  const [customersCursor, setCustomersCursor] = useState<QueryDocumentSnapshot | DocumentSnapshot | null>(null);
  const [customersHasMore, setCustomersHasMore] = useState(false);
  const [loadingMoreCustomers, setLoadingMoreCustomers] = useState(false);

  const [paymentsCursor, setPaymentsCursor] = useState<QueryDocumentSnapshot | DocumentSnapshot | null>(null);
  const [paymentsHasMore, setPaymentsHasMore] = useState(false);
  const [loadingMorePayments, setLoadingMorePayments] = useState(false);

  const loadedSlicesRef = useRef<Set<string>>(new Set());

  // Admin sign-in
  const [adminEmail, setAdminEmail] = useState("admin@wildbeaver.in");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [signingInAdmin, setSigningInAdmin] = useState(false);
  const [authError, setAuthError] = useState("");

  // New Product form
  const [showAddProductForm, setShowAddProductForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("240 GSM HEAVYWEIGHT");
  const [newDescription, setNewDescription] = useState("");
  const [newPrice, setNewPrice] = useState("1499");
  const [newComparePrice, setNewComparePrice] = useState("1899");
  const [newCategory, setNewCategory] = useState("t-shirts");
  const [newColor, setNewColor] = useState("");
  const [newColorHex, setNewColorHex] = useState("#141414");
  const [newColors, setNewColors] = useState<{ name: string; hex: string }[]>([
    { name: "Jet Black", hex: "#141414" },
  ]);
  const [newSizes, setNewSizes] = useState<TeeSize[]>(ALL_SIZES);
  const [newBestSeller, setNewBestSeller] = useState(true);
  const [newArrival, setNewArrival] = useState(true);
  const [newFeatured, setNewFeatured] = useState(true);
  const [newStock, setNewStock] = useState("25");
  const [newVariantInventory, setNewVariantInventory] = useState<Record<string, number>>({});
  const [newImages, setNewImages] = useState<string[]>([
    "/images/products/untamed-black.jpg",
  ]);
  const [newColorImages, setNewColorImages] = useState<Record<string, string[]>>({});
  const [newImageUrlInput, setNewImageUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);

  // Edit Product modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editColorName, setEditColorName] = useState("");
  const [editColorHex, setEditColorHex] = useState("#141414");
  const [editImageUrlInput, setEditImageUrlInput] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    type: "product" | "coupon" | "category";
    id: string;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Category Management modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatSlug, setEditingCatSlug] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);

  // Tracking number edits per order
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});

  // New Coupon form
  const [couponCode, setCouponCode] = useState("");
  const [couponValue, setCouponValue] = useState("15");
  const [couponType, setCouponType] = useState<"percentage" | "fixed">("percentage");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  // Keep admin view synced immediately with live StoreContext cache (zero extra reads on open)
  useEffect(() => {
    if (liveProducts.length > 0) setProducts(liveProducts);
  }, [liveProducts]);

  useEffect(() => {
    if (liveCoupons.length > 0) setCoupons(liveCoupons);
  }, [liveCoupons]);

  useEffect(() => {
    setSettings(liveSettings);
  }, [liveSettings]);

  const loadOrdersInitial = async () => {
    const res = await fetchOrdersPage(25, null);
    setOrders(res.items);
    setOrdersCursor(res.lastDoc);
    setOrdersHasMore(res.hasMore);
    loadedSlicesRef.current.add("orders");
  };

  const loadMoreOrders = async () => {
    if (!ordersHasMore || !ordersCursor || loadingMoreOrders) return;
    setLoadingMoreOrders(true);
    try {
      const res = await fetchOrdersPage(25, ordersCursor);
      setOrders((prev) => {
        const seen = new Set(prev.map((o) => o.id));
        return [...prev, ...res.items.filter((o) => !seen.has(o.id))];
      });
      setOrdersCursor(res.lastDoc);
      setOrdersHasMore(res.hasMore);
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const loadCustomersInitial = async () => {
    const res = await fetchCustomersPage(30, null);
    setCustomers(res.items);
    setCustomersCursor(res.lastDoc);
    setCustomersHasMore(res.hasMore);
    loadedSlicesRef.current.add("customers");
  };

  const loadMoreCustomers = async () => {
    if (!customersHasMore || !customersCursor || loadingMoreCustomers) return;
    setLoadingMoreCustomers(true);
    try {
      const res = await fetchCustomersPage(30, customersCursor);
      setCustomers((prev) => {
        const seen = new Set(prev.map((c) => c.uid));
        return [...prev, ...res.items.filter((c) => !seen.has(c.uid))];
      });
      setCustomersCursor(res.lastDoc);
      setCustomersHasMore(res.hasMore);
    } finally {
      setLoadingMoreCustomers(false);
    }
  };

  const loadPaymentsInitial = async () => {
    const res = await fetchPaymentsPage(25, null);
    setPayments(res.items);
    setPaymentsCursor(res.lastDoc);
    setPaymentsHasMore(res.hasMore);
    loadedSlicesRef.current.add("payments");
  };

  const loadMorePayments = async () => {
    if (!paymentsHasMore || !paymentsCursor || loadingMorePayments) return;
    setLoadingMorePayments(true);
    try {
      const res = await fetchPaymentsPage(25, paymentsCursor);
      setPayments((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...res.items.filter((p) => !seen.has(p.id))];
      });
      setPaymentsCursor(res.lastDoc);
      setPaymentsHasMore(res.hasMore);
    } finally {
      setLoadingMorePayments(false);
    }
  };

  const loadAuditInitial = async () => {
    const res = await fetchAuditLogsPage(25, null);
    setAuditLogs(res.items);
    loadedSlicesRef.current.add("audit");
  };

  const loadMessagesInitial = async () => {
    const msgs = await fetchContactMessages(50);
    setMessages(msgs);
    loadedSlicesRef.current.add("messages");
  };

  const refreshAdminData = async () => {
    await Promise.all([
      loadOrdersInitial(),
      loadCustomersInitial(),
      loadPaymentsInitial(),
      loadAuditInitial(),
      ...(loadedSlicesRef.current.has("messages") ? [loadMessagesInitial()] : []),
    ]);
  };

  // Lazy-load only the Firestore slices required for the active admin tab
  useEffect(() => {
    if (user?.role !== "admin") return;
    const loaded = loadedSlicesRef.current;
    const tasks: Promise<void>[] = [];

    if (tab === "overview") {
      if (!loaded.has("orders")) tasks.push(loadOrdersInitial());
      if (!loaded.has("customers")) tasks.push(loadCustomersInitial());
      if (!loaded.has("payments")) tasks.push(loadPaymentsInitial());
      if (!loaded.has("audit")) tasks.push(loadAuditInitial());
    } else if (tab === "orders" || tab === "coupons") {
      if (!loaded.has("orders")) tasks.push(loadOrdersInitial());
    } else if (tab === "customers") {
      if (!loaded.has("customers")) tasks.push(loadCustomersInitial());
      if (!loaded.has("orders")) tasks.push(loadOrdersInitial());
      if (!loaded.has("payments")) tasks.push(loadPaymentsInitial());
    } else if (tab === "payments") {
      if (!loaded.has("payments")) tasks.push(loadPaymentsInitial());
    } else if (tab === "whatsapp-promos") {
      if (!loaded.has("customers")) tasks.push(loadCustomersInitial());
      if (!loaded.has("orders")) tasks.push(loadOrdersInitial());
    } else if (tab === "messages") {
      if (!loaded.has("messages")) tasks.push(loadMessagesInitial());
    } else if (tab === "audit") {
      if (!loaded.has("audit")) tasks.push(loadAuditInitial());
    }

    if (tasks.length > 0) {
      Promise.all(tasks).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, user?.uid, user?.role]);

  if (!user || user.role !== "admin") {
    return (
      <section className="min-h-[80vh] bg-[#F8F5F0] flex items-center justify-center py-12 px-4 sm:px-6">
        <div className="w-full max-w-[440px]">
          <div className="relative overflow-hidden rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] shadow-[0_20px_55px_rgba(33,26,22,0.08)]">
            {/* Top Espresso-to-Bronze Accent Bar */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#211A16] via-[#A98B5E] to-[#211A16]" />

            <div className="p-7 sm:p-9">
              {/* Brand Logo & Admin Badge */}
              <div className="flex flex-col items-center text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/wildbeaver-logo.png"
                  alt="WILDBEAVER"
                  width={974}
                  height={199}
                  className="h-9 sm:h-10 w-auto object-contain mb-3.5"
                />

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF3E6] border border-[#E7D5B4] text-[10px] font-semibold tracking-[0.14em] uppercase text-[#8A6D3B]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#A98B5E]" />
                  Admin Portal
                </span>

                <h1 className="mt-3.5 font-serif text-[25px] sm:text-[28px] leading-tight tracking-[0.04em] uppercase text-[#211A16]">
                  Store Command Center
                </h1>

                <p className="mt-1.5 text-[12.5px] text-[#6B5F56] max-w-[320px] leading-relaxed">
                  Manage products, inventory, orders, WhatsApp campaigns, and store settings.
                </p>
              </div>

              {/* Quick Admin Email Switcher */}
              <div className="mt-5 flex items-center justify-center gap-2 flex-wrap">
                {["admin@wildbeaver.in", "support@wildbeaver.in"].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAdminEmail(preset);
                      setAuthError("");
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                      adminEmail.toLowerCase() === preset
                        ? "bg-[#211A16] text-[#F8F5F0] shadow-xs"
                        : "bg-[#F4EFE8] text-[#5C5148] hover:text-[#211A16]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAuthError("");
                  setSigningInAdmin(true);
                  try {
                    await signIn(adminEmail, adminPassword || "admin123");
                  } catch (err) {
                    setAuthError(
                      err instanceof Error ? err.message : "Sign-in failed."
                    );
                  } finally {
                    setSigningInAdmin(false);
                  }
                }}
                className="mt-6 space-y-4"
              >
                <div>
                  <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                    Admin Email
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-[#8E8278] absolute left-3.5 pointer-events-none" />
                    <input
                      type="email"
                      required
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@wildbeaver.in"
                      className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] placeholder:text-[#9C9187] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                    Password
                  </label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-[#8E8278] absolute left-3.5 pointer-events-none" />
                    <input
                      type={showAdminPassword ? "text" : "password"}
                      required
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter admin password"
                      className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] placeholder:text-[#9C9187] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword((v) => !v)}
                      aria-label={showAdminPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 p-1 text-[#8E8278] hover:text-[#211A16] transition-colors cursor-pointer"
                    >
                      {showAdminPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {authError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200/80 text-[12px] text-red-700 leading-snug">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingInAdmin}
                  className="group w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11.5px] font-semibold tracking-[0.15em] uppercase py-3.5 px-5 hover:bg-[#332822] active:scale-[0.99] transition-all shadow-[0_8px_20px_rgba(33,26,22,0.18)] cursor-pointer disabled:opacity-50"
                >
                  {signingInAdmin ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Signing In...
                    </>
                  ) : (
                    <>
                      Sign In to Admin
                      <ArrowRight className="w-3.5 h-3.5 text-[#A98B5E] transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 pt-4 border-t border-[#EFE8DF] flex items-center justify-between text-[11.5px] text-[#7A6E65]">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 hover:text-[#211A16] transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Store
                </Link>
                <Link
                  href="/account"
                  className="underline underline-offset-4 hover:text-[#211A16] transition-colors"
                >
                  Customer Login
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
  const lowStockCount = products.filter((p) =>
    p.variants.some((v) => v.inventory < 10)
  ).length;

  async function handleSeedFirestore() {
    setSeeding(true);
    try {
      const res = await seedFirestoreDatabase();
      const [freshProducts, freshCoupons] = await Promise.all([
        fetchProducts(),
        fetchCoupons(),
      ]);
      setProducts(freshProducts);
      setCoupons(freshCoupons);
      await refreshCoupons();
      notify(
        `Seeded ${res.products} products, ${res.coupons} coupons & ${res.reviews} reviews to Firestore!`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Seed failed.");
    } finally {
      setSeeding(false);
    }
  }

  const isDuplicateNewProductName = Boolean(
    newName.trim() &&
      products.some(
        (p) =>
          p.name.trim().toLowerCase() === newName.trim().toLowerCase() ||
          p.slug ===
            newName
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
      )
  );

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    if (isDuplicateNewProductName) {
      notify(`A product named "${newName.trim().toUpperCase()}" already exists.`);
      return;
    }
    const slug = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const priceNum = Number(newPrice) || 1499;
    const compareNum = Number(newComparePrice) || undefined;
    const stockNum = Number(newStock) || 20;
    const skuBase = `WB-${slug.slice(0, 4).toUpperCase()}`;

    const finalColors =
      newColors.length > 0
        ? newColors
        : [{ name: newColor.trim() || "Jet Black", hex: newColorHex || "#141414" }];
    const finalSizes = newSizes.length > 0 ? newSizes : ALL_SIZES;

    const generatedVariants = finalColors.flatMap((c) => {
      const colorCode = c.name
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 3)
        .toUpperCase() || "CLR";
      return finalSizes.map((s) => ({
        id: `${skuBase}-${colorCode}-${s}`.toLowerCase(),
        size: s,
        color: c.name,
        colorHex: c.hex,
        sku: `${skuBase}-${colorCode}-${s}`,
        price: priceNum,
        compareAtPrice: compareNum,
        inventory:
          newVariantInventory[`${c.name}__${s}`] !== undefined
            ? newVariantInventory[`${c.name}__${s}`]
            : stockNum,
      }));
    });

    const selectedCollections: string[] = [];
    if (newBestSeller) selectedCollections.push("best-sellers");
    if (newArrival) selectedCollections.push("new-arrivals");
    if (newCategory === "combos") selectedCollections.push("combos");

    // Clean per-colour images map (keep only active colours with at least 1 image)
    const cleanedColorImages: Record<string, string[]> = {};
    for (const c of finalColors) {
      const list = (newColorImages[c.name] || []).map((u) => u.trim()).filter(Boolean);
      if (list.length > 0) cleanedColorImages[c.name] = list;
    }
    const firstColorImgs =
      cleanedColorImages[finalColors[0]?.name] ||
      Object.values(cleanedColorImages)[0] ||
      [];
    const cleanedCommon = newImages.map((u) => u.trim()).filter(Boolean);
    const hasOnlyPlaceholder =
      cleanedCommon.length === 1 &&
      cleanedCommon[0] === "/images/products/untamed-black.jpg";
    const finalImages =
      !hasOnlyPlaceholder && cleanedCommon.length > 0
        ? cleanedCommon
        : firstColorImgs.length > 0
        ? firstColorImgs
        : ["/images/products/untamed-black.jpg"];

    const prod: Product = {
      id: `wb-${Date.now()}`,
      slug,
      name: newName.trim().toUpperCase(),
      subtitle: newSubtitle.trim().toUpperCase(),
      shortDescription:
        newDescription.trim() || `${newName} — ${newSubtitle} combed cotton tee.`,
      description:
        newDescription.trim() ||
        `WildBeaver ${newName} crafted from heavyweight 100% combed cotton with monochrome screen printing and woven tag.`,
      category: newCategory,
      collections: selectedCollections,
      price: priceNum,
      compareAtPrice: compareNum,
      images: finalImages,
      ...(Object.keys(cleanedColorImages).length > 0
        ? { colorImages: cleanedColorImages }
        : {}),
      sizes: finalSizes,
      colors: finalColors,
      variants: generatedVariants,
      fabric: "100% Combed Cotton · 240 GSM",
      fit: "Relaxed Boxy Fit",
      careInstructions: ["Machine wash cold inside-out", "Line dry in shade"],
      featured: newFeatured,
      bestSeller: newBestSeller,
      rating: 5.0,
      reviewCount: 1,
      createdAt: new Date().toISOString(),
    };

    await saveProduct(prod);
    setProducts((prev) => [prod, ...prev]);
    setNewName("");
    setNewDescription("");
    setNewVariantInventory({});
    setNewImages(["/images/products/untamed-black.jpg"]);
    setNewColorImages({});
    setNewImageUrlInput("");
    setShowAddProductForm(false);
    notify(`Added product "${prod.name}"`);
  }

  /** Ensure every (colour × size) pair has its own dedicated variant object */
  function ensureVariantMatrix(prod: Product): Product {
    const colors =
      prod.colors && prod.colors.length > 0
        ? prod.colors
        : [{ name: prod.variants[0]?.color || "Standard", hex: prod.variants[0]?.colorHex || "#141414" }];
    const sizes = prod.sizes && prod.sizes.length > 0 ? prod.sizes : ALL_SIZES;
    const skuBase = `WB-${prod.slug.slice(0, 4).toUpperCase()}`;

    const nextVariants = colors.flatMap((c) => {
      const cc =
        c.name
          .replace(/[^a-zA-Z0-9]/g, "")
          .slice(0, 3)
          .toUpperCase() || "CLR";
      return sizes.map((sz) => {
        const existing = prod.variants.find(
          (v) =>
            v.size === sz &&
            (v.color || "").toLowerCase() === c.name.toLowerCase()
        );
        if (existing) {
          return {
            ...existing,
            color: c.name,
            colorHex: c.hex,
            price: prod.price,
            compareAtPrice: prod.compareAtPrice,
          };
        }
        return {
          id: `${skuBase}-${cc}-${sz}`.toLowerCase(),
          size: sz,
          color: c.name,
          colorHex: c.hex,
          sku: `${skuBase}-${cc}-${sz}`,
          price: prod.price,
          compareAtPrice: prod.compareAtPrice,
          inventory: 15,
        };
      });
    });

    return {
      ...prod,
      colors,
      sizes,
      variants: nextVariants,
    };
  }

  async function handleSaveEditedProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;
    const dupEdit = products.some(
      (p) =>
        p.id !== editingProduct.id &&
        p.name.trim().toLowerCase() === editingProduct.name.trim().toLowerCase()
    );
    if (dupEdit) {
      notify(
        `Another product named "${editingProduct.name.trim().toUpperCase()}" already exists.`
      );
      return;
    }
    const synced = ensureVariantMatrix(editingProduct);
    // Clean per-colour images map and sync fallback primary images if needed
    const cleanedColorImages: Record<string, string[]> = {};
    for (const c of synced.colors) {
      const list = (synced.colorImages?.[c.name] || [])
        .map((u) => u.trim())
        .filter(Boolean);
      if (list.length > 0) cleanedColorImages[c.name] = list;
    }
    const firstColorImgs =
      cleanedColorImages[synced.colors[0]?.name] ||
      Object.values(cleanedColorImages)[0] ||
      [];
    const cleanedCommon = (synced.images || []).map((u) => u.trim()).filter(Boolean);
    const finalProduct: Product = {
      ...synced,
      images: cleanedCommon.length > 0 ? cleanedCommon : firstColorImgs,
      colorImages: cleanedColorImages,
    };
    await saveProduct(finalProduct);
    setProducts((prev) => prev.map((p) => (p.id === finalProduct.id ? finalProduct : p)));
    setEditingProduct(null);
    notify(`Updated "${finalProduct.name}"`);
  }

  const categories: ProductCategoryOption[] =
    settings?.productCategories && settings.productCategories.length > 0
      ? settings.productCategories
      : DEFAULT_PRODUCT_CATEGORIES;

  const getCategoryLabel = (slug: string) =>
    categories.find((c) => c.slug === slug)?.name || slug;

  async function persistCategories(nextCategories: ProductCategoryOption[]) {
    const baseSettings: StoreSettings = settings || DEFAULT_STORE_SETTINGS;
    const nextSettings: StoreSettings = {
      ...baseSettings,
      productCategories: nextCategories,
    };
    await saveStoreSettings(nextSettings);
    setSettings(nextSettings);
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const baseSlug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    if (!baseSlug) return;
    if (
      categories.some(
        (c) =>
          c.slug === baseSlug || c.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      notify(`Category "${trimmed}" already exists`);
      return;
    }
    setSavingCategory(true);
    try {
      const next = [...categories, { slug: baseSlug, name: trimmed }];
      await persistCategories(next);
      setNewCatName("");
      setNewCategory(baseSlug);
      notify(`Category "${trimmed}" added`);
    } finally {
      setSavingCategory(false);
    }
  }

  async function handleSaveEditCategory(slug: string) {
    const trimmed = editingCatName.trim();
    if (!trimmed) return;
    if (
      categories.some(
        (c) =>
          c.slug !== slug && c.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      notify(`Category "${trimmed}" already exists`);
      return;
    }
    setSavingCategory(true);
    try {
      const next = categories.map((c) =>
        c.slug === slug ? { ...c, name: trimmed } : c
      );
      await persistCategories(next);
      setEditingCatSlug(null);
      setEditingCatName("");
      notify(`Category updated to "${trimmed}"`);
    } finally {
      setSavingCategory(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.type === "product") {
        await removeProduct(pendingDelete.id);
        setProducts((prev) => prev.filter((p) => p.id !== pendingDelete.id));
        notify(`Deleted product "${pendingDelete.label}"`);
      } else if (pendingDelete.type === "category") {
        const next = categories.filter((c) => c.slug !== pendingDelete.id);
        if (next.length === 0) {
          notify("At least one category is required.");
        } else {
          await persistCategories(next);
          if (newCategory === pendingDelete.id) {
            setNewCategory(next[0].slug);
          }
          notify(`Deleted category "${pendingDelete.label}"`);
        }
      } else {
        await deleteCoupon(pendingDelete.id);
        setCoupons((prev) => prev.filter((c) => c.id !== pendingDelete.id));
        await refreshCoupons();
        notify(`Deleted coupon "${pendingDelete.label}"`);
      }
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleFileUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    folder: "products" | "videos",
    onDone: (url: string) => void
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadMediaAsset(file, folder);
      onDone(url);
      notify("Uploaded media asset");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleMultiImageUpload(
    e: React.ChangeEvent<HTMLInputElement>,
    onDone: (urls: string[]) => void
  ) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const url = await uploadMediaAsset(file, "products");
        uploadedUrls.push(url);
      }
      onDone(uploadedUrls);
      notify(
        `Uploaded ${uploadedUrls.length} image${uploadedUrls.length === 1 ? "" : "s"}`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleOrderUpdate(orderId: string, status: OrderStatus) {
    const tracking = trackingDrafts[orderId] ?? "";
    await updateOrderStatus(orderId, status, tracking);
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, status, trackingNumber: tracking } : o
      )
    );
    notify(`Order updated (${status})`);
  }

  async function handleAddCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!couponCode.trim()) return;
    const cpn: Coupon = {
      id: `cpn-${Date.now()}`,
      code: couponCode.trim().toUpperCase(),
      type: couponType,
      value: Number(couponValue) || 10,
      active: true,
    };
    await saveCoupon(cpn);
    setCoupons((prev) => [cpn, ...prev]);
    await refreshCoupons();
    setCouponCode("");
    notify(`Coupon ${cpn.code} created`);
  }

  async function handleToggleCoupon(cpn: Coupon) {
    const updated = { ...cpn, active: !cpn.active };
    await saveCoupon(updated);
    setCoupons((prev) => prev.map((c) => (c.id === cpn.id ? updated : c)));
    await refreshCoupons();
    notify(`Coupon ${cpn.code} ${updated.active ? "activated" : "paused"}`);
  }

  function requestDeleteCoupon(id: string, code: string) {
    setPendingDelete({ type: "coupon", id, label: code });
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    await saveStoreSettings(settings);
    notify("Storefront & Hero Video settings saved live!");
  }

  return (
    <div className="min-h-screen bg-[#F5F5F4] text-neutral-900">
      {/* Admin Top Bar */}
      <div className="bg-white border-b border-neutral-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            WildBeaver Admin Dashboard
          </h1>
          <p className="text-xs text-neutral-500">
            Backend:{" "}
            {isFirebaseConfigured ? (
              <span className="text-emerald-700 font-medium">
                Live Firebase Firestore &amp; Auth
              </span>
            ) : (
              <span className="text-amber-700 font-medium">
                Local Preview Mode (add .env.local for live Firebase sync)
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {toast && (
            <span className="inline-flex items-center gap-1.5 text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-md">
              <Check className="w-3.5 h-3.5" />
              {toast}
            </span>
          )}
          {isFirebaseConfigured && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedFirestore}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 bg-amber-50 text-amber-900 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? "Seeding..." : "Seed Catalog to Firestore"}
            </button>
          )}
          <Link
            href="/"
            className="text-xs font-medium px-3.5 py-2 border border-neutral-300 rounded-md hover:bg-neutral-50"
          >
            View Storefront →
          </Link>
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3.5 py-2 border border-red-200 bg-red-50 text-red-700 rounded-md hover:bg-red-100 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </div>

      <div className="max-w-[1360px] mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-1.5">
          {[
            { id: "overview" as const, label: "Overview", icon: LayoutDashboard },
            {
              id: "customers" as const,
              label: `Customer Management (${customers.filter((c) => c.accountStatus !== "deleted").length})`,
              icon: Users,
            },
            {
              id: "orders" as const,
              label: `Order Management (${orders.length})`,
              icon: ShoppingCart,
            },
            {
              id: "returns" as const,
              label: "Returns & Exchanges",
              icon: RotateCcw,
            },
            {
              id: "inventory" as const,
              label: "Inventory Ledger",
              icon: Boxes,
            },
            {
              id: "payments" as const,
              label: `Payment Management (${payments.length})`,
              icon: CreditCard,
            },
            { id: "products" as const, label: "Products & Inventory", icon: Package },
            {
              id: "categories" as const,
              label: `Categories (${categories.length})`,
              icon: LayoutGrid,
            },
            {
              id: "banners" as const,
              label: `Banner Management (${banners.length})`,
              icon: ImageIcon,
            },
            {
              id: "reviews" as const,
              label: "Product Reviews",
              icon: Star,
            },
            {
              id: "review-settings" as const,
              label: "Review Settings",
              icon: SlidersHorizontal,
            },
            { id: "coupons" as const, label: "Coupons", icon: Tag },
            {
              id: "whatsapp-promos" as const,
              label: "WhatsApp Promos",
              icon: MessageSquare,
            },
            {
              id: "whatsapp-billing" as const,
              label: "WhatsApp Billing",
              icon: Wallet,
            },
            {
              id: "messages" as const,
              label: `Messages (${messages.length})`,
              icon: Mail,
            },
            {
              id: "storefront" as const,
              label: "Hero Video & Settings",
              icon: Video,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  tab === item.id
                    ? "bg-[#211A16] text-white"
                    : "bg-white text-neutral-700 hover:bg-neutral-100 border border-neutral-200"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => signOut()}
              className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </aside>

        {/* Main Panel */}
        <div className="lg:col-span-9 space-y-6">
          {tab === "overview" && (
            <AdminOverviewPanel
              products={products}
              orders={orders}
              customers={customers}
              payments={payments}
              coupons={coupons}
              messages={messages}
              banners={banners}
              auditLogs={auditLogs}
              onNavigate={(nextTab) => setTab(nextTab as TabId)}
              onRefresh={refreshAdminData}
            />
          )}

          {tab === "products" && (
            <div className="space-y-6">
              {/* Products Header + Add Product Trigger */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#211A16]">
                    Products ({products.length})
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Manage your WildBeaver t-shirt catalog, variants, pricing, and stock.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddProductForm(true)}
                  className="inline-flex items-center gap-2 bg-[#211A16] text-white text-xs font-medium uppercase tracking-wider px-5 py-2.5 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Product
                </button>
              </div>

              {/* Add Product Modal (matches Edit Product layout) */}
              {showAddProductForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                  <div
                    className="absolute inset-0 bg-black/50"
                    onClick={() => setShowAddProductForm(false)}
                  />
                  <form
                    onSubmit={handleAddProduct}
                    className="relative w-full max-w-[560px] bg-white rounded-xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
                  >
                    <div className="flex items-center justify-between border-b pb-3">
                      <h3 className="font-semibold text-base">
                        Add New Product{newName.trim() ? ` — ${newName.trim().toUpperCase()}` : ""}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowAddProductForm(false)}
                        aria-label="Close add product modal"
                        className="cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-neutral-500 mb-1">
                          Name
                        </label>
                        <input
                          required
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="e.g. RIDGE PRO"
                          className={`w-full px-3 py-2 border rounded-md text-sm ${
                            isDuplicateNewProductName
                              ? "border-red-500 bg-red-50/40 focus:outline-none"
                              : ""
                          }`}
                        />
                        {isDuplicateNewProductName && (
                          <p className="mt-1 text-[11px] text-red-600 font-medium">
                            A product with this name already exists.
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs text-neutral-500 mb-1">
                          Subtitle
                        </label>
                        <input
                          value={newSubtitle}
                          onChange={(e) => setNewSubtitle(e.target.value)}
                          placeholder="240 GSM HEAVYWEIGHT"
                          className="w-full px-3 py-2 border rounded-md text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-neutral-500 mb-1">
                          Price (₹)
                        </label>
                        <input
                          type="number"
                          required
                          value={newPrice}
                          onChange={(e) => setNewPrice(e.target.value)}
                          placeholder="1499"
                          className="w-full px-3 py-2 border rounded-md text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-neutral-500 mb-1">
                          Compare Price (₹)
                        </label>
                        <input
                          type="number"
                          value={newComparePrice}
                          onChange={(e) => setNewComparePrice(e.target.value)}
                          placeholder="1899"
                          className="w-full px-3 py-2 border rounded-md text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-neutral-500 mb-1">
                        Category
                      </label>
                      <div className="flex items-center gap-2">
                        <select
                          value={newCategory}
                          onChange={(e) => setNewCategory(e.target.value)}
                          className="flex-1 px-3 py-2 border rounded-md text-sm"
                        >
                          {categories.map((cat) => (
                            <option key={cat.slug} value={cat.slug}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setCategoryModalOpen(true)}
                          className="px-3 py-2 border rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer shrink-0"
                        >
                          Manage
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-neutral-500 mb-1">
                        Description
                      </label>
                      <textarea
                        rows={3}
                        value={newDescription}
                        onChange={(e) => setNewDescription(e.target.value)}
                        placeholder="Describe fabric weight, fit, print details, and finish..."
                        className="w-full px-3 py-2 border rounded-md text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-neutral-500 mb-1.5">
                        Display Tags &amp; Collections
                      </label>
                      <div className="flex flex-wrap items-center gap-5 px-3.5 py-2.5 rounded-lg border border-neutral-200 bg-neutral-50 text-xs text-neutral-700">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newBestSeller}
                            onChange={(e) => setNewBestSeller(e.target.checked)}
                            className="accent-[#211A16]"
                          />
                          Best Seller
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newArrival}
                            onChange={(e) => setNewArrival(e.target.checked)}
                            className="accent-[#211A16]"
                          />
                          New Arrival
                        </label>
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newFeatured}
                            onChange={(e) => setNewFeatured(e.target.checked)}
                            className="accent-[#211A16]"
                          />
                          Featured Product
                        </label>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="block text-xs text-neutral-500">
                        Colours &amp; Sizes (Variants)
                      </label>
                      {newColors.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          {newColors.map((c) => (
                            <span
                              key={c.name}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-neutral-200 bg-neutral-50 text-xs"
                            >
                              <span
                                className="w-3 h-3 rounded-full border border-neutral-300"
                                style={{ backgroundColor: c.hex }}
                              />
                              {c.name}
                              {newColors.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNewColors((prev) =>
                                      prev.filter((item) => item.name !== c.name)
                                    )
                                  }
                                  className="text-neutral-400 hover:text-red-600 cursor-pointer"
                                  aria-label={`Remove ${c.name}`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          title="Pick colour hex"
                          className="h-10 w-10 p-1 border rounded-md cursor-pointer bg-white shrink-0"
                        />
                        <input
                          value={newColor}
                          onChange={(e) => setNewColor(e.target.value)}
                          placeholder="Add colour (e.g. Pine Green, Charcoal)"
                          className="flex-1 min-w-0 px-3 py-2 border rounded-md text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const name = newColor.trim();
                            if (!name) return;
                            if (
                              !newColors.some(
                                (c) => c.name.toLowerCase() === name.toLowerCase()
                              )
                            ) {
                              setNewColors((prev) => [
                                ...prev,
                                { name, hex: newColorHex },
                              ]);
                            }
                            setNewColor("");
                          }}
                          className="px-3.5 py-2 border rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer shrink-0"
                        >
                          + Add Colour
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs text-neutral-500">Sizes:</span>
                        {ALL_SIZES.map((sz) => {
                          const active = newSizes.includes(sz);
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() =>
                                setNewSizes((prev) =>
                                  prev.includes(sz)
                                    ? prev.length > 1
                                      ? prev.filter((s) => s !== sz)
                                      : prev
                                    : ALL_SIZES.filter(
                                        (s) => s === sz || prev.includes(s)
                                      )
                                )
                              }
                              className={`px-3 py-1 rounded-md border text-xs font-medium cursor-pointer ${
                                active
                                  ? "bg-[#211A16] text-white border-[#211A16]"
                                  : "bg-white text-neutral-600 border-neutral-300"
                              }`}
                            >
                              {sz}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Inventory by Variant (Colour × Size) */}
                    <div className="space-y-2.5">
                      <label className="block text-xs text-neutral-500">
                        Inventory by Variant (Colour × Size)
                      </label>
                      {newColors.map((c) => (
                        <div
                          key={c.name}
                          className="rounded-lg border border-neutral-200 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center gap-2 text-xs font-medium text-neutral-800">
                            <span
                              className="w-3 h-3 rounded-full border border-neutral-300"
                              style={{ backgroundColor: c.hex }}
                            />
                            {c.name}
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                            {newSizes.map((sz) => {
                              const key = `${c.name}__${sz}`;
                              const val =
                                newVariantInventory[key] !== undefined
                                  ? newVariantInventory[key]
                                  : Number(newStock) || 25;
                              return (
                                <div key={sz} className="text-center">
                                  <span className="block text-[11px] font-medium text-neutral-600 mb-1">
                                    {sz}
                                  </span>
                                  <input
                                    type="number"
                                    min={0}
                                    value={val}
                                    onChange={(e) =>
                                      setNewVariantInventory((prev) => ({
                                        ...prev,
                                        [key]: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      }))
                                    }
                                    className="w-full px-2 py-1.5 border rounded-md text-center text-sm"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Per-Colour & Common Product Images */}
                    <ColorImagesEditor
                      colors={newColors}
                      colorImages={newColorImages}
                      commonImages={newImages}
                      uploading={uploading}
                      onUploadFiles={handleMultiImageUpload}
                      onChangeColorImages={setNewColorImages}
                      onChangeCommonImages={setNewImages}
                    />

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAddProductForm(false)}
                        className="px-5 py-2.5 border rounded-md text-xs font-medium uppercase tracking-wider hover:bg-neutral-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isDuplicateNewProductName}
                        className="bg-[#211A16] text-white text-xs font-medium uppercase tracking-wider px-5 py-2.5 rounded-md cursor-pointer hover:bg-neutral-800 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        Save Product
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Product List Table */}
              <div className="bg-white rounded-xl border border-neutral-200 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs uppercase text-neutral-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Total Stock</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {products.map((p) => {
                      const totalStock = p.variants.reduce(
                        (s, v) => s + v.inventory,
                        0
                      );
                      return (
                        <tr key={p.id}>
                          <td className="px-4 py-3 font-medium">
                            {p.name}
                            <span className="block text-xs text-neutral-500 font-normal">
                              {p.subtitle}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-neutral-600">
                            {getCategoryLabel(p.category)}
                          </td>
                          <td className="px-4 py-3">{formatPrice(p.price)}</td>
                          <td className="px-4 py-3">{totalStock} units</td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingProduct(ensureVariantMatrix(p))
                              }
                              className="text-neutral-700 hover:text-black p-1 cursor-pointer"
                              aria-label={`Edit ${p.name}`}
                            >
                              <Pencil className="w-4 h-4 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDelete({
                                  type: "product",
                                  id: p.id,
                                  label: p.name,
                                })
                              }
                              className="text-red-600 hover:text-red-800 p-1 cursor-pointer"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="w-4 h-4 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "banners" && (
            <BannerManagementPanel
              banners={banners}
              products={products}
              onNotify={notify}
            />
          )}

          {tab === "reviews" && (
            <ProductReviewsPanel adminId={user.uid} onNotify={notify} />
          )}

          {tab === "review-settings" && (
            <ReviewSettingsPanel onNotify={notify} />
          )}

          {tab === "customers" && (
            <div className="space-y-4">
              <CustomerManagementPanel
                customers={customers}
                orders={orders}
                payments={payments}
                adminUid={user.uid}
                onRefresh={refreshAdminData}
                onNotify={notify}
              />
              {customersHasMore && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={loadMoreCustomers}
                    disabled={loadingMoreCustomers}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-[#211A16] hover:bg-neutral-50 cursor-pointer disabled:opacity-50"
                  >
                    {loadingMoreCustomers && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {loadingMoreCustomers ? "Loading more customers..." : "Load More Customers"}
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "orders" && (
            <div className="space-y-4">
              <OrderManagementPanel
                orders={orders}
                adminUid={user.uid}
                onRefresh={refreshAdminData}
                onNotify={notify}
              />
              {ordersHasMore && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={loadMoreOrders}
                    disabled={loadingMoreOrders}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-[#211A16] hover:bg-neutral-50 cursor-pointer disabled:opacity-50"
                  >
                    {loadingMoreOrders && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {loadingMoreOrders ? "Loading more orders..." : "Load More Orders"}
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "payments" && (
            <div className="space-y-4">
              <PaymentManagementPanel
                payments={payments}
                adminUid={user.uid}
                onRefresh={refreshAdminData}
                onNotify={notify}
              />
              {paymentsHasMore && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={loadMorePayments}
                    disabled={loadingMorePayments}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-[#211A16] hover:bg-neutral-50 cursor-pointer disabled:opacity-50"
                  >
                    {loadingMorePayments && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {loadingMorePayments ? "Loading more payments..." : "Load More Payments"}
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "coupons" && (
            <CouponManagementPanel
              coupons={coupons}
              orders={orders}
              products={products}
              onCouponsChanged={setCoupons}
              onRefreshStoreCoupons={refreshCoupons}
              onNotify={notify}
            />
          )}

          {tab === "categories" && (
            <CategoryManagementPanel
              categories={categories}
              products={products}
              onSaveCategories={persistCategories}
              onNotify={notify}
            />
          )}

          {tab === "messages" && (
            <div className="bg-white rounded-xl border border-neutral-200 p-6">
              <h2 className="text-base font-semibold mb-4">Customer Messages</h2>
              {messages.length === 0 ? (
                <p className="text-sm text-neutral-500 py-8 text-center">
                  No contact form messages yet.
                </p>
              ) : (
                <div className="space-y-4">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 border border-neutral-200 rounded-lg"
                    >
                      <div className="flex items-center justify-between text-xs text-neutral-500">
                        <span className="font-semibold text-neutral-900 text-sm">
                          {m.name} ({m.email})
                        </span>
                        <span>
                          {new Date(m.createdAt).toLocaleDateString("en-IN")}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-neutral-700">{m.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "storefront" && settings && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white rounded-xl border border-neutral-200 p-6 space-y-4"
            >
              <h2 className="text-base font-semibold">
                Homepage Hero Video &amp; Live Storefront Settings
              </h2>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Top Announcement Bar Text
                </label>
                <input
                  value={settings.announcementText}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      announcementText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Hero Headline Line 1
                  </label>
                  <input
                    value={settings.heroHeadlineLine1}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        heroHeadlineLine1: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Hero Headline Line 2
                  </label>
                  <input
                    value={settings.heroHeadlineLine2}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        heroHeadlineLine2: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Hero Subtitle
                </label>
                <input
                  value={settings.heroSubtitle}
                  onChange={(e) =>
                    setSettings({ ...settings, heroSubtitle: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Hero MP4 Video Path / URL (default: /videos/hero-video.mp4)
                </label>
                <div className="flex gap-3">
                  <input
                    value={settings.heroVideoMp4}
                    onChange={(e) =>
                      setSettings({ ...settings, heroVideoMp4: e.target.value })
                    }
                    className="flex-1 px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <label className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 rounded-md text-xs font-medium cursor-pointer hover:bg-neutral-50">
                    <Upload className="w-3.5 h-3.5" />
                    Upload MP4
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(e) =>
                        handleFileUpload(e, "videos", (url) =>
                          setSettings({ ...settings, heroVideoMp4: url })
                        )
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-neutral-100">
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Free Shipping Threshold (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.freeShippingThreshold ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        freeShippingThreshold: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <p className="text-[10.5px] text-neutral-400 mt-1">
                    0 = FREE shipping on all orders
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    Shipping Charge Below Threshold (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.flatShippingRate ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        flatShippingRate: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <p className="text-[10.5px] text-neutral-400 mt-1">
                    Flat shipping fee (0 = free shipping)
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-600 mb-1">
                    COD Convenience Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={settings.codCharge ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        codCharge: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <p className="text-[10.5px] text-neutral-400 mt-1">
                    Extra charge on Cash on Delivery (0 = free COD)
                  </p>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settings.codEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, codEnabled: e.target.checked })
                  }
                />
                Enable Cash on Delivery (COD) at checkout
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(settings.whatsappNotifications?.enabled)}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      whatsappNotifications: {
                        enabled: e.target.checked,
                        notifyConfirmed: true,
                        notifyProcessing: true,
                        notifyShipped: true,
                        notifyOutForDelivery: true,
                        notifyDelivered: true,
                        notifyCancelled: true,
                        notifyReturnApproved: true,
                        notifyRefundProcessed: true,
                      },
                    })
                  }
                />
                Enable Automated WhatsApp Order Status Notifications
              </label>
              <button
                type="submit"
                className="bg-[#211A16] text-white text-xs uppercase tracking-wider px-6 py-2.5 rounded-md cursor-pointer hover:bg-neutral-800"
              >
                Save Storefront Settings
              </button>
            </form>
          )}

          {tab === "whatsapp-promos" && (
            <WhatsAppPromoPanel
              customers={customers}
              orders={orders}
              coupons={coupons}
              adminEmail={user?.email || "admin@wildbeaver.in"}
              onNotify={notify}
            />
          )}

          {tab === "whatsapp-billing" && (
            <WhatsAppBillingPanel onNotify={notify} />
          )}

          {tab === "inventory" && (
            <InventoryManagementPanel
              products={products}
              adminUid={user?.uid || "admin"}
              onProductsUpdated={setProducts}
              onNotify={notify}
            />
          )}

          {tab === "returns" && <ReturnsManagementPanel onNotify={notify} />}
        </div>
      </div>

      {/* Edit Product Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setEditingProduct(null)}
          />
          <form
            onSubmit={handleSaveEditedProduct}
            className="relative w-full max-w-[560px] bg-white rounded-xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-semibold text-base">
                Edit Product — {editingProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Name</label>
                <input
                  required
                  value={editingProduct.name}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">
                  Subtitle
                </label>
                <input
                  value={editingProduct.subtitle}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      subtitle: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">
                  Price (₹)
                </label>
                <input
                  type="number"
                  required
                  value={editingProduct.price}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      price: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">
                  Compare Price (₹)
                </label>
                <input
                  type="number"
                  value={editingProduct.compareAtPrice || ""}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      compareAtPrice: e.target.value
                        ? Number(e.target.value)
                        : undefined,
                    })
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Category
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={editingProduct.category}
                  onChange={(e) =>
                    setEditingProduct({
                      ...editingProduct,
                      category: e.target.value,
                    })
                  }
                  className="flex-1 px-3 py-2 border rounded-md text-sm"
                >
                  {!categories.some((c) => c.slug === editingProduct.category) && (
                    <option value={editingProduct.category}>
                      {editingProduct.category}
                    </option>
                  )}
                  {categories.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(true)}
                  className="px-3 py-2 border border-neutral-300 rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer shrink-0"
                >
                  Manage
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">
                Description
              </label>
              <textarea
                rows={3}
                value={editingProduct.description}
                onChange={(e) =>
                  setEditingProduct({
                    ...editingProduct,
                    description: e.target.value,
                  })
                }
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-2">
                Display Tags &amp; Collections
              </label>
              <div className="flex flex-wrap items-center gap-5 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-xs text-neutral-800">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.bestSeller)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      const cols = new Set(editingProduct.collections || []);
                      if (checked) cols.add("best-sellers");
                      else cols.delete("best-sellers");
                      setEditingProduct({
                        ...editingProduct,
                        bestSeller: checked,
                        collections: Array.from(cols),
                      });
                    }}
                    className="accent-[#211A16]"
                  />
                  Best Seller
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(editingProduct.collections || []).includes("new-arrivals")}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      const cols = new Set(editingProduct.collections || []);
                      if (checked) cols.add("new-arrivals");
                      else cols.delete("new-arrivals");
                      setEditingProduct({
                        ...editingProduct,
                        collections: Array.from(cols),
                      });
                    }}
                    className="accent-[#211A16]"
                  />
                  New Arrival
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.featured)}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        featured: e.target.checked,
                      })
                    }
                    className="accent-[#211A16]"
                  />
                  Featured Product
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-2">
                Colours &amp; Sizes (Variants)
              </label>
              <div className="flex flex-wrap gap-2 mb-2.5">
                {(editingProduct.colors || []).map((c, idx) => (
                  <span
                    key={`${c.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-neutral-200 bg-neutral-50 text-xs"
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-neutral-300"
                      style={{ backgroundColor: c.hex }}
                    />
                    {c.name}
                    {editingProduct.colors.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProduct({
                            ...editingProduct,
                            colors: editingProduct.colors.filter((_, i) => i !== idx),
                            variants: editingProduct.variants.filter(
                              (v) => v.color !== c.name
                            ),
                          })
                        }
                        className="text-neutral-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove ${c.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 mb-3">
                <input
                  type="color"
                  value={editColorHex}
                  onChange={(e) => setEditColorHex(e.target.value)}
                  className="h-9 w-9 p-0.5 border border-neutral-300 rounded cursor-pointer bg-white shrink-0"
                />
                <input
                  value={editColorName}
                  onChange={(e) => setEditColorName(e.target.value)}
                  placeholder="Add colour (e.g. Pine Green, Charcoal)"
                  className="flex-1 px-3 py-2 border rounded-md text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    const name = editColorName.trim();
                    if (!name) return;
                    if (
                      editingProduct.colors.some(
                        (c) => c.name.toLowerCase() === name.toLowerCase()
                      )
                    ) {
                      return;
                    }
                    const colorCode =
                      name
                        .replace(/[^a-zA-Z0-9]/g, "")
                        .slice(0, 3)
                        .toUpperCase() || "CLR";
                    const skuBase = `WB-${editingProduct.slug.slice(0, 4).toUpperCase()}`;
                    const sizesToUse =
                      editingProduct.sizes.length > 0 ? editingProduct.sizes : ALL_SIZES;
                    const addedVariants = sizesToUse.map((sz) => ({
                      id: `${skuBase}-${colorCode}-${sz}-${Date.now().toString().slice(-3)}`.toLowerCase(),
                      size: sz,
                      color: name,
                      colorHex: editColorHex,
                      sku: `${skuBase}-${colorCode}-${sz}`,
                      price: editingProduct.price,
                      compareAtPrice: editingProduct.compareAtPrice,
                      inventory: 15,
                    }));
                    setEditingProduct({
                      ...editingProduct,
                      colors: [
                        ...(editingProduct.colors || []),
                        { name, hex: editColorHex },
                      ],
                      variants: [...editingProduct.variants, ...addedVariants],
                    });
                    setEditColorName("");
                  }}
                  className="px-3 py-2 border border-neutral-300 rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer"
                >
                  + Add Colour
                </button>
              </div>

              {/* Size toggles */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-neutral-500 mr-1">Sizes:</span>
                {ALL_SIZES.map((sz) => {
                  const active = editingProduct.sizes.includes(sz);
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        if (active && editingProduct.sizes.length <= 1) return;
                        if (active) {
                          setEditingProduct({
                            ...editingProduct,
                            sizes: editingProduct.sizes.filter((s) => s !== sz),
                            variants: editingProduct.variants.filter((v) => v.size !== sz),
                          });
                        } else {
                          const skuBase = `WB-${editingProduct.slug.slice(0, 4).toUpperCase()}`;
                          const newSizeVariants = editingProduct.colors.map((c) => {
                            const cc =
                              c.name
                                .replace(/[^a-zA-Z0-9]/g, "")
                                .slice(0, 3)
                                .toUpperCase() || "CLR";
                            return {
                              id: `${skuBase}-${cc}-${sz}-${Date.now().toString().slice(-3)}`.toLowerCase(),
                              size: sz,
                              color: c.name,
                              colorHex: c.hex,
                              sku: `${skuBase}-${cc}-${sz}`,
                              price: editingProduct.price,
                              compareAtPrice: editingProduct.compareAtPrice,
                              inventory: 15,
                            };
                          });
                          setEditingProduct({
                            ...editingProduct,
                            sizes: ALL_SIZES.filter(
                              (s) => s === sz || editingProduct.sizes.includes(s)
                            ),
                            variants: [...editingProduct.variants, ...newSizeVariants],
                          });
                        }
                      }}
                      className={`px-2.5 py-1 rounded border text-xs font-medium cursor-pointer ${
                        active
                          ? "bg-[#211A16] text-white border-[#211A16]"
                          : "bg-white text-neutral-600 border-neutral-300"
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs text-neutral-500 mb-2">
                Inventory by Variant (Colour × Size)
              </label>
              <div className="space-y-3">
                {editingProduct.colors.map((c) => {
                  const colorVariants = editingProduct.variants.filter(
                    (v) => v.color === c.name
                  );
                  const displayVariants =
                    colorVariants.length > 0 ? colorVariants : editingProduct.variants;
                  return (
                    <div
                      key={c.name}
                      className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 space-y-2"
                    >
                      <p className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
                        <span
                          className="w-3 h-3 rounded-full border border-neutral-300"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </p>
                      <div className="grid grid-cols-5 gap-2">
                        {displayVariants.map((v) => (
                          <div key={v.id} className="text-center">
                            <span className="block text-[11px] font-medium mb-1">
                              {v.size}
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={v.inventory}
                              onChange={(e) =>
                                setEditingProduct({
                                  ...editingProduct,
                                  variants: editingProduct.variants.map((item) =>
                                    item.id === v.id
                                      ? {
                                          ...item,
                                          inventory: Number(e.target.value) || 0,
                                        }
                                      : item
                                  ),
                                })
                              }
                              className="w-full px-2 py-1.5 bg-white border rounded-md text-xs text-center"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            {/* Per-Colour & Common Product Images */}
            <ColorImagesEditor
              colors={editingProduct.colors || []}
              colorImages={editingProduct.colorImages || {}}
              commonImages={editingProduct.images || []}
              uploading={uploading}
              onUploadFiles={handleMultiImageUpload}
              onChangeColorImages={(nextColorImages) =>
                setEditingProduct((prev) =>
                  prev ? { ...prev, colorImages: nextColorImages } : prev
                )
              }
              onChangeCommonImages={(nextImages) =>
                setEditingProduct((prev) =>
                  prev ? { ...prev, images: nextImages } : prev
                )
              }
            />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setEditImageUrlInput("");
                }}
                className="px-4 py-2 border rounded-md text-xs uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#211A16] text-white rounded-md text-xs uppercase tracking-wider cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage Categories Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => {
              setCategoryModalOpen(false);
              setEditingCatSlug(null);
            }}
          />
          <div className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-base text-neutral-900">
                  Manage Product Categories
                </h3>
                <p className="text-xs text-neutral-500">
                  Add, rename, or delete categories across Admin &amp; Shop.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCategoryModalOpen(false);
                  setEditingCatSlug(null);
                }}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCategory} className="flex items-center gap-2">
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name (e.g. Polo Tees)"
                className="flex-1 px-3 py-2 border border-neutral-300 rounded-md text-sm"
              />
              <button
                type="submit"
                disabled={savingCategory || !newCatName.trim()}
                className="px-3.5 py-2 bg-[#211A16] text-white text-xs uppercase tracking-wider rounded-md cursor-pointer hover:bg-neutral-800 disabled:opacity-50 shrink-0"
              >
                + Add
              </button>
            </form>

            <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-lg max-h-[50vh] overflow-y-auto">
              {categories.map((cat) => {
                const isEditing = editingCatSlug === cat.slug;
                return (
                  <div
                    key={cat.slug}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveEditCategory(cat.slug);
                            } else if (e.key === "Escape") {
                              setEditingCatSlug(null);
                            }
                          }}
                          autoFocus
                          className="flex-1 px-2.5 py-1 border border-neutral-300 rounded text-sm"
                        />
                        <button
                          type="button"
                          disabled={savingCategory || !editingCatName.trim()}
                          onClick={() => handleSaveEditCategory(cat.slug)}
                          className="px-2.5 py-1 bg-[#211A16] text-white text-xs rounded cursor-pointer hover:bg-neutral-800 disabled:opacity-50"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatSlug(null)}
                          className="px-2 py-1 border border-neutral-300 text-xs rounded cursor-pointer hover:bg-neutral-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-neutral-900 truncate">
                            {cat.name}
                          </p>
                          <p className="text-[11px] text-neutral-400 font-mono">
                            {cat.slug}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatSlug(cat.slug);
                              setEditingCatName(cat.name);
                            }}
                            aria-label={`Edit ${cat.name}`}
                            className="p-1.5 text-neutral-600 hover:text-black cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={categories.length <= 1}
                            onClick={() =>
                              setPendingDelete({
                                type: "category",
                                id: cat.slug,
                                label: cat.name,
                              })
                            }
                            aria-label={`Delete ${cat.name}`}
                            title={
                              categories.length <= 1
                                ? "At least one category is required"
                                : `Delete ${cat.name}`
                            }
                            className="p-1.5 text-red-600 hover:text-red-800 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Global Admin Delete Confirmation Modal */}
      {pendingDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/55"
            onClick={() => !deleting && setPendingDelete(null)}
          />
          <div className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-full bg-red-50 text-red-600">
                  <Trash2 className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-semibold text-base text-neutral-900">
                    Confirm Deletion
                  </h3>
                  <p className="text-xs text-neutral-500">
                    This action cannot be undone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-neutral-700">
              Are you sure you want to permanently delete this{" "}
              <span className="font-semibold">{pendingDelete.type}</span>:{" "}
              <strong className="text-neutral-900">
                &ldquo;{pendingDelete.label}&rdquo;
              </strong>
              ?
            </p>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 border border-neutral-300 rounded-md text-xs uppercase font-medium cursor-pointer hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-md text-xs uppercase font-semibold tracking-wider cursor-pointer hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
