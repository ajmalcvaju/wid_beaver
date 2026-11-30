"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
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
  Boxes,
  RotateCcw,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { BannerManagementPanel } from "@/components/admin/banners/BannerManagementPanel";
import { ProductReviewsPanel } from "@/components/admin/reviews/ProductReviewsPanel";
import { ReviewSettingsPanel } from "@/components/admin/reviews/ReviewSettingsPanel";
import { CustomerManagementPanel } from "@/components/admin/customers/CustomerManagementPanel";
import { OrderManagementPanel } from "@/components/admin/orders/OrderManagementPanel";
import { PaymentManagementPanel } from "@/components/admin/payments/PaymentManagementPanel";
import { AdminAuditLogPanel } from "@/components/admin/audit/AdminAuditLogPanel";
import { WhatsAppPromoPanel } from "@/components/admin/marketing/WhatsAppPromoPanel";
import { InventoryManagementPanel } from "@/components/admin/inventory/InventoryManagementPanel";
import { ReturnsManagementPanel } from "@/components/admin/returns/ReturnsManagementPanel";
import {
  fetchAdminAuditLogs,
  fetchAllCustomers,
} from "@/lib/firebase/customers";
import { fetchAllPayments } from "@/lib/firebase/payments";
import {
  fetchProducts,
  saveProduct,
  removeProduct,
  fetchOrders,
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
import type {
  AdminAuditLog,
  Coupon,
  Order,
  OrderStatus,
  PaymentRecord,
  Product,
  StoreSettings,
  TeeSize,
  UserProfile,
} from "@/types/ecommerce";

type TabId =
  | "overview"
  | "products"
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
  | "messages"
  | "audit"
  | "storefront";

const ALL_SIZES: TeeSize[] = ["S", "M", "L", "XL", "XXL"];

export default function AdminDashboardPage() {
  const { user, signIn, refreshCoupons, banners } = useStore();
  const [tab, setTab] = useState<TabId>("overview");
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [toast, setToast] = useState("");
  const [seeding, setSeeding] = useState(false);

  // Admin sign-in
  const [adminEmail, setAdminEmail] = useState("admin@wildbeaver.in");
  const [adminPassword, setAdminPassword] = useState("");
  const [authError, setAuthError] = useState("");

  // New Product form
  const [newName, setNewName] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("240 GSM HEAVYWEIGHT");
  const [newPrice, setNewPrice] = useState("1499");
  const [newComparePrice, setNewComparePrice] = useState("1899");
  const [newCategory, setNewCategory] = useState("t-shirts");
  const [newColor, setNewColor] = useState("Jet Black");
  const [newStock, setNewStock] = useState("25");
  const [newImageUrl, setNewImageUrl] = useState("/images/products/untamed-black.jpg");
  const [uploading, setUploading] = useState(false);

  // Edit Product modal
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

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

  const refreshAdminData = async () => {
    const [prods, ords, custs, pays, logs, cpns, msgs, setts] = await Promise.all([
      fetchProducts(),
      fetchOrders(),
      fetchAllCustomers(),
      fetchAllPayments(),
      fetchAdminAuditLogs(),
      fetchCoupons(),
      fetchContactMessages(),
      fetchStoreSettings(),
    ]);
    setProducts(prods);
    setOrders(ords);
    setCustomers(custs);
    setPayments(pays);
    setAuditLogs(logs);
    setCoupons(cpns);
    setMessages(msgs);
    setSettings(setts);
  };

  useEffect(() => {
    if (user?.role === "admin") {
      refreshAdminData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user || user.role !== "admin") {
    return (
      <section className="min-h-[70vh] bg-[#F4F1EC] flex items-center justify-center p-6">
        <div className="w-full max-w-[420px] bg-white rounded-xl border border-neutral-200 p-8 shadow-sm">
          <div className="flex items-center gap-2 text-[#211A16]">
            <ShieldAlert className="w-5 h-5 text-[#A98B5E]" />
            <h1 className="text-lg font-semibold">WildBeaver Admin Access</h1>
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            Sign in with your admin account (<code>admin@wildbeaver.in</code> or{" "}
            <code>support@wildbeaver.in</code>) to manage products, inventory, orders, coupons, and hero videos.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAuthError("");
              try {
                await signIn(adminEmail, adminPassword || "admin123");
              } catch (err) {
                setAuthError(
                  err instanceof Error ? err.message : "Sign-in failed."
                );
              }
            }}
            className="mt-5 space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-3 py-2 border border-neutral-300 rounded-md text-sm"
              />
            </div>
            {authError && <p className="text-xs text-red-600">{authError}</p>}
            <button
              type="submit"
              className="w-full bg-[#211A16] text-white text-xs tracking-wider uppercase py-3 rounded-md hover:bg-neutral-800 cursor-pointer"
            >
              Sign In to Admin
            </button>
          </form>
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

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const slug = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const priceNum = Number(newPrice) || 1499;
    const compareNum = Number(newComparePrice) || undefined;
    const stockNum = Number(newStock) || 20;
    const skuBase = `WB-${slug.slice(0, 4).toUpperCase()}`;

    const prod: Product = {
      id: `wb-${Date.now()}`,
      slug,
      name: newName.trim().toUpperCase(),
      subtitle: newSubtitle.trim().toUpperCase(),
      shortDescription: `${newName} — ${newSubtitle} combed cotton tee.`,
      description: `WildBeaver ${newName} crafted from heavyweight 100% combed cotton with monochrome screen printing and woven tag.`,
      category: newCategory,
      collections: ["new-arrivals", "best-sellers"],
      price: priceNum,
      compareAtPrice: compareNum,
      images: [newImageUrl],
      sizes: ALL_SIZES,
      colors: [{ name: newColor, hex: "#141414" }],
      variants: ALL_SIZES.map((s) => ({
        id: `${skuBase}-${s}`.toLowerCase(),
        size: s,
        color: newColor,
        colorHex: "#141414",
        sku: `${skuBase}-${s}`,
        price: priceNum,
        compareAtPrice: compareNum,
        inventory: stockNum,
      })),
      fabric: "100% Combed Cotton · 240 GSM",
      fit: "Relaxed Boxy Fit",
      careInstructions: ["Machine wash cold inside-out", "Line dry in shade"],
      featured: true,
      bestSeller: true,
      rating: 5.0,
      reviewCount: 1,
      createdAt: new Date().toISOString(),
    };

    await saveProduct(prod);
    setProducts((prev) => [prod, ...prev]);
    setNewName("");
    notify(`Added product "${prod.name}"`);
  }

  async function handleSaveEditedProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;
    const synced: Product = {
      ...editingProduct,
      variants: editingProduct.variants.map((v) => ({
        ...v,
        price: editingProduct.price,
        compareAtPrice: editingProduct.compareAtPrice,
      })),
    };
    await saveProduct(synced);
    setProducts((prev) => prev.map((p) => (p.id === synced.id ? synced : p)));
    setEditingProduct(null);
    notify(`Updated "${synced.name}"`);
  }

  async function handleDeleteProduct(id: string) {
    await removeProduct(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    notify("Product deleted");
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

  async function handleDeleteCoupon(id: string) {
    await deleteCoupon(id);
    setCoupons((prev) => prev.filter((c) => c.id !== id));
    await refreshCoupons();
    notify("Coupon deleted");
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
              id: "messages" as const,
              label: `Messages (${messages.length})`,
              icon: Mail,
            },
            {
              id: "audit" as const,
              label: `Audit Log (${auditLogs.length})`,
              icon: ClipboardList,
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
        </aside>

        {/* Main Panel */}
        <div className="lg:col-span-9 space-y-6">
          {tab === "overview" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Total Products", value: String(products.length) },
                { label: "Total Orders", value: String(orders.length) },
                { label: "Gross Revenue", value: formatPrice(totalRevenue) },
                { label: "Low Stock Alerts", value: String(lowStockCount) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white rounded-xl border border-neutral-200 p-5"
                >
                  <p className="text-xs text-neutral-500 uppercase tracking-wider">
                    {stat.label}
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-neutral-900">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === "products" && (
            <div className="space-y-6">
              {/* Add Product Form */}
              <form
                onSubmit={handleAddProduct}
                className="bg-white rounded-xl border border-neutral-200 p-6 space-y-4"
              >
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Add New T-Shirt Product
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Product Name (e.g. RIDGE PRO)"
                    className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <input
                    value={newSubtitle}
                    onChange={(e) => setNewSubtitle(e.target.value)}
                    placeholder="Subtitle (e.g. 240 GSM HEAVYWEIGHT)"
                    className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <input
                    type="number"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="Price (INR)"
                    className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <input
                    type="number"
                    value={newComparePrice}
                    onChange={(e) => setNewComparePrice(e.target.value)}
                    placeholder="MRP / Compare Price (optional)"
                    className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  >
                    <option value="t-shirts">Heavyweight T-Shirts</option>
                    <option value="oversized">Oversized Tees</option>
                    <option value="combos">Combo Packs</option>
                  </select>
                  <input
                    value={newColor}
                    onChange={(e) => setNewColor(e.target.value)}
                    placeholder="Colour Name"
                    className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    placeholder="Stock/size"
                    className="w-28 px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <input
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    placeholder="Image URL"
                    className="flex-1 min-w-[220px] px-3 py-2 border border-neutral-300 rounded-md text-sm"
                  />
                  <label className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 rounded-md text-xs font-medium cursor-pointer hover:bg-neutral-50">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? "Uploading..." : "Upload Image"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        handleFileUpload(e, "products", setNewImageUrl)
                      }
                    />
                  </label>
                  <button
                    type="submit"
                    className="bg-[#211A16] text-white text-xs uppercase tracking-wider px-5 py-2.5 rounded-md cursor-pointer hover:bg-neutral-800"
                  >
                    Save Product
                  </button>
                </div>
              </form>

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
                            {p.category}
                          </td>
                          <td className="px-4 py-3">{formatPrice(p.price)}</td>
                          <td className="px-4 py-3">{totalStock} units</td>
                          <td className="px-4 py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => setEditingProduct(p)}
                              className="text-neutral-700 hover:text-black p-1 cursor-pointer"
                              aria-label={`Edit ${p.name}`}
                            >
                              <Pencil className="w-4 h-4 inline" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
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
            <CustomerManagementPanel
              customers={customers}
              orders={orders}
              payments={payments}
              adminUid={user.uid}
              onRefresh={refreshAdminData}
              onNotify={notify}
            />
          )}

          {tab === "orders" && (
            <OrderManagementPanel
              orders={orders}
              adminUid={user.uid}
              onRefresh={refreshAdminData}
              onNotify={notify}
            />
          )}

          {tab === "payments" && (
            <PaymentManagementPanel
              payments={payments}
              adminUid={user.uid}
              onRefresh={refreshAdminData}
              onNotify={notify}
            />
          )}

          {tab === "audit" && <AdminAuditLogPanel logs={auditLogs} />}

          {tab === "coupons" && (
            <div className="bg-white rounded-xl border border-neutral-200 p-6 space-y-5">
              <h2 className="text-base font-semibold">Manage Coupons</h2>
              <form
                onSubmit={handleAddCoupon}
                className="flex flex-wrap gap-3 items-center"
              >
                <input
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Code (e.g. WILD15)"
                  className="px-3 py-2 border border-neutral-300 rounded-md text-sm uppercase"
                />
                <select
                  value={couponType}
                  onChange={(e) =>
                    setCouponType(e.target.value as "percentage" | "fixed")
                  }
                  className="px-3 py-2 border border-neutral-300 rounded-md text-sm"
                >
                  <option value="percentage">% Off</option>
                  <option value="fixed">Flat ₹ Off</option>
                </select>
                <input
                  type="number"
                  required
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                  placeholder="Value"
                  className="w-24 px-3 py-2 border border-neutral-300 rounded-md text-sm"
                />
                <button
                  type="submit"
                  className="bg-[#211A16] text-white text-xs uppercase tracking-wider px-5 py-2.5 rounded-md cursor-pointer"
                >
                  Add Coupon
                </button>
              </form>

              <div className="divide-y divide-neutral-100 border-t border-neutral-200">
                {coupons.map((c) => (
                  <div
                    key={c.id}
                    className="py-3 flex items-center justify-between text-sm"
                  >
                    <div>
                      <span className="font-mono font-semibold">{c.code}</span>
                      <span className="ml-3 text-neutral-500">
                        {c.type === "percentage"
                          ? `${c.value}% off`
                          : `${formatPrice(c.value)} off`}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleCoupon(c)}
                        className={`text-xs px-2.5 py-1 rounded-full cursor-pointer ${
                          c.active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-neutral-100 text-neutral-500"
                        }`}
                      >
                        {c.active ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCoupon(c.id)}
                        className="text-red-600 hover:text-red-800 cursor-pointer"
                        aria-label={`Delete ${c.code}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
                Inventory by Size
              </label>
              <div className="grid grid-cols-5 gap-2">
                {editingProduct.variants.map((v) => (
                  <div key={v.id} className="text-center">
                    <span className="block text-xs font-medium mb-1">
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
                              ? { ...item, inventory: Number(e.target.value) || 0 }
                              : item
                          ),
                        })
                      }
                      className="w-full px-2 py-1.5 border rounded-md text-sm text-center"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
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
    </div>
  );
}
