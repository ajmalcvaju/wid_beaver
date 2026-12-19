"use client";

import React, { useMemo, useState } from "react";
import {
  TrendingUp,
  ShoppingBag,
  Users,
  IndianRupee,
  Package,
  AlertTriangle,
  Truck,
  CreditCard,
  Tag,
  MapPin,
  BarChart3,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCcw,
  RefreshCw,
  ArrowUpRight,
  Mail,
  Image as ImageIcon,
  ClipboardList,
  Layers,
  Award,
} from "lucide-react";
import { formatPrice } from "@/lib/format";
import type {
  AdminAuditLog,
  Coupon,
  Order,
  PaymentRecord,
  Product,
  TeeSize,
  UserProfile,
} from "@/types/ecommerce";
import type { ContactMessage } from "@/lib/firebase/firestore";
import type { Banner } from "@/types/banner";

type DateRangeKey = "all" | "today" | "7d" | "30d" | "month";

interface AdminOverviewPanelProps {
  products: Product[];
  orders: Order[];
  customers: UserProfile[];
  payments: PaymentRecord[];
  coupons: Coupon[];
  messages: ContactMessage[];
  banners: Banner[];
  auditLogs: AdminAuditLog[];
  onNavigate: (tab: string) => void;
  onRefresh: () => Promise<void> | void;
}

const CANCELLED_STATUSES = new Set([
  "cancelled",
  "payment_failed",
  "refunded",
  "returned",
  "rto_delivered",
]);

const RETURN_STATUSES = new Set([
  "return_requested",
  "return_approved",
  "pickup_scheduled",
  "return_in_transit",
  "return_received",
  "returned",
  "rto_initiated",
  "rto_delivered",
]);

const PENDING_DISPATCH_STATUSES = new Set([
  "pending",
  "confirmed",
  "processing",
  "packed",
]);

const IN_TRANSIT_STATUSES = new Set(["shipped", "out_for_delivery"]);

const PAID_PAYMENT_STATUSES = new Set(["paid", "successful"]);

const ALL_SIZES: TeeSize[] = ["S", "M", "L", "XL", "XXL"];

function parseDate(iso?: string): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isWithinRange(iso: string | undefined, range: DateRangeKey): boolean {
  if (range === "all") return true;
  const d = parseDate(iso);
  if (!d) return false;
  const now = new Date();
  if (range === "today") {
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    );
  }
  if (range === "month") {
    return (
      d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    );
  }
  const days = range === "7d" ? 7 : 30;
  const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  return d >= cutoff;
}

function formatShortDate(iso?: string): string {
  const d = parseDate(iso);
  if (!d) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
}

function statusBadgeClass(status: string): string {
  if (status === "delivered") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (IN_TRANSIT_STATUSES.has(status)) return "bg-blue-50 text-blue-700 border-blue-200";
  if (PENDING_DISPATCH_STATUSES.has(status)) return "bg-amber-50 text-amber-800 border-amber-200";
  if (RETURN_STATUSES.has(status)) return "bg-purple-50 text-purple-700 border-purple-200";
  if (CANCELLED_STATUSES.has(status)) return "bg-red-50 text-red-700 border-red-200";
  return "bg-neutral-100 text-neutral-700 border-neutral-200";
}

export function AdminOverviewPanel({
  products,
  orders,
  customers,
  payments,
  coupons,
  messages,
  banners,
  auditLogs,
  onNavigate,
  onRefresh,
}: AdminOverviewPanelProps) {
  const [range, setRange] = useState<DateRangeKey>("all");
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  // Filtered datasets by selected date range
  const filteredOrders = useMemo(
    () => orders.filter((o) => isWithinRange(o.createdAt, range)),
    [orders, range]
  );

  const filteredCustomers = useMemo(
    () => customers.filter((c) => isWithinRange(c.createdAt, range)),
    [customers, range]
  );

  // Core order & revenue analytics
  const metrics = useMemo(() => {
    const validOrders = filteredOrders.filter(
      (o) => !CANCELLED_STATUSES.has(o.status)
    );
    const cancelledOrders = filteredOrders.filter((o) =>
      CANCELLED_STATUSES.has(o.status)
    );
    const returnOrders = filteredOrders.filter((o) =>
      RETURN_STATUSES.has(o.status)
    );
    const pendingDispatchOrders = filteredOrders.filter((o) =>
      PENDING_DISPATCH_STATUSES.has(o.status)
    );
    const inTransitOrders = filteredOrders.filter((o) =>
      IN_TRANSIT_STATUSES.has(o.status)
    );
    const deliveredOrders = filteredOrders.filter(
      (o) => o.status === "delivered"
    );

    const grossRevenue = validOrders.reduce((s, o) => s + (o.total || 0), 0);
    const totalSubtotal = validOrders.reduce((s, o) => s + (o.subtotal || 0), 0);
    const totalDiscounts = validOrders.reduce((s, o) => s + (o.discount || 0), 0);
    const totalShipping = validOrders.reduce(
      (s, o) => s + (o.shippingCost || 0) + (o.codCharge || 0),
      0
    );
    const totalTax = validOrders.reduce(
      (s, o) =>
        s +
        (o.tax || (o.cgst || 0) + (o.sgst || 0) + (o.igst || 0)),
      0
    );
    const totalRefunds = filteredOrders.reduce(
      (s, o) => s + (o.refundAmount || 0),
      0
    );
    const netRevenue = Math.max(0, grossRevenue - totalRefunds);

    // Today's revenue regardless of filter (for quick pulse)
    const todayOrders = orders.filter(
      (o) => isWithinRange(o.createdAt, "today") && !CANCELLED_STATUSES.has(o.status)
    );
    const todayRevenue = todayOrders.reduce((s, o) => s + (o.total || 0), 0);

    const totalUnitsSold = validOrders.reduce(
      (s, o) => s + o.items.reduce((acc, it) => acc + (it.quantity || 0), 0),
      0
    );
    const aov = validOrders.length > 0 ? grossRevenue / validOrders.length : 0;
    const avgItemsPerOrder =
      validOrders.length > 0 ? totalUnitsSold / validOrders.length : 0;

    // Payment method & collection breakdown
    const onlineOrders = validOrders.filter((o) => o.paymentMethod === "online");
    const codOrders = validOrders.filter((o) => o.paymentMethod === "cod");
    const onlineRevenue = onlineOrders.reduce((s, o) => s + (o.total || 0), 0);
    const codRevenue = codOrders.reduce((s, o) => s + (o.total || 0), 0);

    const collectedRevenue = validOrders
      .filter((o) => PAID_PAYMENT_STATUSES.has(o.paymentStatus))
      .reduce((s, o) => s + (o.amountPaid ?? o.total ?? 0), 0);
    const pendingCodCollection = validOrders
      .filter(
        (o) =>
          o.paymentMethod === "cod" && !PAID_PAYMENT_STATUSES.has(o.paymentStatus)
      )
      .reduce((s, o) => s + (o.total || 0), 0);
    const failedPaymentsCount =
      filteredOrders.filter((o) => o.paymentStatus === "failed").length +
      payments.filter(
        (p) =>
          p.paymentStatus === "failed" && isWithinRange(p.createdAt, range)
      ).length;

    // Shiprocket dispatch metrics
    const shiprocketDispatched = filteredOrders.filter(
      (o) => Boolean(o.shiprocketOrderId || o.trackingNumber)
    ).length;

    // Coupon usage
    const ordersWithCoupon = validOrders.filter((o) => Boolean(o.couponCode));
    const couponMap = new Map<string, { uses: number; discount: number }>();
    ordersWithCoupon.forEach((o) => {
      const code = (o.couponCode || "").toUpperCase();
      if (!code) return;
      const cur = couponMap.get(code) || { uses: 0, discount: 0 };
      cur.uses += 1;
      cur.discount += o.discount || 0;
      couponMap.set(code, cur);
    });
    const topCoupons = Array.from(couponMap.entries())
      .map(([code, data]) => ({ code, ...data }))
      .sort((a, b) => b.uses - a.uses)
      .slice(0, 5);

    // Delivery rate & cancellation rate
    const deliveryRate =
      filteredOrders.length > 0
        ? Math.round((deliveredOrders.length / filteredOrders.length) * 100)
        : 0;
    const cancelRate =
      filteredOrders.length > 0
        ? Math.round((cancelledOrders.length / filteredOrders.length) * 100)
        : 0;

    // Repeat buyers (by userId or shipping phone)
    const buyerCounts = new Map<string, number>();
    validOrders.forEach((o) => {
      const key =
        o.userId ||
        o.shippingAddress?.phone?.replace(/\D/g, "") ||
        o.id;
      buyerCounts.set(key, (buyerCounts.get(key) || 0) + 1);
    });
    const uniqueBuyers = buyerCounts.size;
    const repeatBuyers = Array.from(buyerCounts.values()).filter(
      (cnt) => cnt > 1
    ).length;
    const repeatBuyerRate =
      uniqueBuyers > 0 ? Math.round((repeatBuyers / uniqueBuyers) * 100) : 0;

    return {
      validOrdersCount: validOrders.length,
      cancelledCount: cancelledOrders.length,
      returnCount: returnOrders.length,
      pendingDispatchCount: pendingDispatchOrders.length,
      inTransitCount: inTransitOrders.length,
      deliveredCount: deliveredOrders.length,
      grossRevenue,
      netRevenue,
      totalSubtotal,
      totalDiscounts,
      totalShipping,
      totalTax,
      totalRefunds,
      todayRevenue,
      todayOrdersCount: todayOrders.length,
      totalUnitsSold,
      aov,
      avgItemsPerOrder,
      onlineOrdersCount: onlineOrders.length,
      codOrdersCount: codOrders.length,
      onlineRevenue,
      codRevenue,
      collectedRevenue,
      pendingCodCollection,
      failedPaymentsCount,
      shiprocketDispatched,
      ordersWithCouponCount: ordersWithCoupon.length,
      topCoupons,
      deliveryRate,
      cancelRate,
      uniqueBuyers,
      repeatBuyers,
      repeatBuyerRate,
    };
  }, [filteredOrders, orders, payments, range]);

  // Inventory & catalog analytics
  const inventoryStats = useMemo(() => {
    let totalVariants = 0;
    let totalStockUnits = 0;
    let totalInventoryValue = 0;
    let lowStockVariants = 0;
    let outOfStockVariants = 0;
    const lowStockList: {
      productName: string;
      sku: string;
      size: string;
      color: string;
      inventory: number;
    }[] = [];
    const categoryMap = new Map<
      string,
      { products: number; units: number; value: number }
    >();

    products.forEach((p) => {
      const cat = p.category || "uncategorized";
      const curCat = categoryMap.get(cat) || { products: 0, units: 0, value: 0 };
      curCat.products += 1;

      p.variants.forEach((v) => {
        totalVariants += 1;
        const qty = v.inventory || 0;
        const threshold = v.lowStockThreshold ?? 5;
        totalStockUnits += qty;
        totalInventoryValue += qty * (v.price || p.price || 0);
        curCat.units += qty;
        curCat.value += qty * (v.price || p.price || 0);

        if (qty <= 0) {
          outOfStockVariants += 1;
          lowStockList.push({
            productName: p.name,
            sku: v.sku,
            size: v.size,
            color: v.color,
            inventory: qty,
          });
        } else if (qty < threshold) {
          lowStockVariants += 1;
          lowStockList.push({
            productName: p.name,
            sku: v.sku,
            size: v.size,
            color: v.color,
            inventory: qty,
          });
        }
      });
      categoryMap.set(cat, curCat);
    });

    lowStockList.sort((a, b) => a.inventory - b.inventory);

    const avgRating =
      products.length > 0
        ? (
            products.reduce((s, p) => s + (p.rating || 0), 0) / products.length
          ).toFixed(1)
        : "0.0";
    const totalReviews = products.reduce((s, p) => s + (p.reviewCount || 0), 0);
    const featuredCount = products.filter((p) => p.featured).length;
    const bestSellerCount = products.filter((p) => p.bestSeller).length;

    return {
      totalVariants,
      totalStockUnits,
      totalInventoryValue,
      lowStockVariants,
      outOfStockVariants,
      lowStockList: lowStockList.slice(0, 8),
      categories: Array.from(categoryMap.entries())
        .map(([slug, data]) => ({ slug, ...data }))
        .sort((a, b) => b.units - a.units),
      avgRating,
      totalReviews,
      featuredCount,
      bestSellerCount,
    };
  }, [products]);

  // Customer insights
  const customerStats = useMemo(() => {
    const active = customers.filter(
      (c) => (c.accountStatus || "active") === "active"
    ).length;
    const blocked = customers.filter(
      (c) => c.accountStatus === "blocked"
    ).length;
    const phoneVerified = customers.filter(
      (c) => c.phoneVerified || Boolean(c.phone)
    ).length;
    const withSavedAddress = customers.filter(
      (c) => Array.isArray(c.addresses) && c.addresses.length > 0
    ).length;

    return {
      total: customers.length,
      inRange: filteredCustomers.length,
      active,
      blocked,
      phoneVerified,
      withSavedAddress,
    };
  }, [customers, filteredCustomers]);

  // 14-day revenue & orders trend
  const dailyTrend = useMemo(() => {
    const days: {
      key: string;
      label: string;
      revenue: number;
      orders: number;
    }[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
      });
      days.push({ key, label, revenue: 0, orders: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));

    orders.forEach((o) => {
      if (CANCELLED_STATUSES.has(o.status)) return;
      const dt = parseDate(o.createdAt);
      if (!dt) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(dt.getDate()).padStart(2, "0")}`;
      const bucket = dayMap.get(key);
      if (bucket) {
        bucket.revenue += o.total || 0;
        bucket.orders += 1;
      }
    });

    const maxRevenue = Math.max(...days.map((d) => d.revenue), 1);
    return { days, maxRevenue };
  }, [orders]);

  // Top-selling products, size demand, color demand & top cities
  const productAndGeoBreakdown = useMemo(() => {
    const productSales = new Map<
      string,
      {
        productId: string;
        name: string;
        image: string;
        units: number;
        revenue: number;
      }
    >();
    const sizeCounts: Record<TeeSize, number> = {
      S: 0,
      M: 0,
      L: 0,
      XL: 0,
      XXL: 0,
    };
    const cityMap = new Map<
      string,
      { city: string; state: string; orders: number; revenue: number }
    >();

    const validOrders = filteredOrders.filter(
      (o) => !CANCELLED_STATUSES.has(o.status)
    );

    validOrders.forEach((o) => {
      o.items.forEach((item) => {
        const cur = productSales.get(item.productId) || {
          productId: item.productId,
          name: item.name,
          image: item.image,
          units: 0,
          revenue: 0,
        };
        cur.units += item.quantity || 0;
        cur.revenue += (item.price || 0) * (item.quantity || 0);
        productSales.set(item.productId, cur);

        if (item.size && item.size in sizeCounts) {
          sizeCounts[item.size] += item.quantity || 0;
        }
      });

      const city = (o.shippingAddress?.city || "Unknown").trim();
      const state = (o.shippingAddress?.state || "").trim();
      const geoKey = `${city.toLowerCase()}|${state.toLowerCase()}`;
      const curGeo = cityMap.get(geoKey) || {
        city,
        state,
        orders: 0,
        revenue: 0,
      };
      curGeo.orders += 1;
      curGeo.revenue += o.total || 0;
      cityMap.set(geoKey, curGeo);
    });

    const topProducts = Array.from(productSales.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6)
      .map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const stockLeft = prod
          ? prod.variants.reduce((s, v) => s + (v.inventory || 0), 0)
          : null;
        return { ...item, stockLeft };
      });

    const totalSizeUnits = Object.values(sizeCounts).reduce((a, b) => a + b, 0);
    const sizeDistribution = ALL_SIZES.map((sz) => ({
      size: sz,
      units: sizeCounts[sz],
      pct:
        totalSizeUnits > 0
          ? Math.round((sizeCounts[sz] / totalSizeUnits) * 100)
          : 0,
    }));

    const topCities = Array.from(cityMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return { topProducts, sizeDistribution, totalSizeUnits, topCities };
  }, [filteredOrders, products]);

  // Recent orders (latest 6)
  const recentOrders = useMemo(() => {
    return [...orders]
      .sort(
        (a, b) =>
          (parseDate(b.createdAt)?.getTime() || 0) -
          (parseDate(a.createdAt)?.getTime() || 0)
      )
      .slice(0, 6);
  }, [orders]);

  const activeCouponsCount = coupons.filter((c) => c.active).length;
  const activeBannersCount = banners.filter((b) => b.status === "active").length;

  const totalPaymentVolume = metrics.onlineRevenue + metrics.codRevenue;
  const onlineSharePct =
    totalPaymentVolume > 0
      ? Math.round((metrics.onlineRevenue / totalPaymentVolume) * 100)
      : 0;
  const codSharePct = totalPaymentVolume > 0 ? 100 - onlineSharePct : 0;

  return (
    <div className="space-y-6">
      {/* Header + Date Range Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-neutral-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-[#211A16] flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#A98B5E]" />
            Store Analytics & Live Statistics
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Real-time overview of revenue, fulfillment, inventory, customers, and channels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
            {(
              [
                { id: "all", label: "All Time" },
                { id: "today", label: "Today" },
                { id: "7d", label: "7D" },
                { id: "30d", label: "30D" },
                { id: "month", label: "This Month" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                  range === opt.id
                    ? "bg-[#211A16] text-white"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border border-neutral-200 rounded-lg bg-white text-neutral-700 hover:bg-neutral-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Row 1: Primary Business KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-neutral-200 p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Gross Revenue
            </p>
            <span className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-[#211A16]">
            {formatPrice(metrics.grossRevenue)}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
            <span>Net: {formatPrice(metrics.netRevenue)}</span>
            <span className="text-emerald-700 font-medium">
              Today: {formatPrice(metrics.todayRevenue)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("orders")}
          className="text-left bg-white rounded-xl border border-neutral-200 p-5 hover:border-[#A98B5E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Total Orders
            </p>
            <span className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-[#211A16]">
            {filteredOrders.length}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
            <span>{metrics.totalUnitsSold} tees sold</span>
            <span className="text-blue-700 font-medium">
              {metrics.deliveryRate}% delivered
            </span>
          </div>
        </button>

        <div className="bg-white rounded-xl border border-neutral-200 p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Avg. Order Value
            </p>
            <span className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-[#211A16]">
            {formatPrice(Math.round(metrics.aov))}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
            <span>{metrics.avgItemsPerOrder.toFixed(1)} items / order</span>
            <span>Discounts: {formatPrice(metrics.totalDiscounts)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("customers")}
          className="text-left bg-white rounded-xl border border-neutral-200 p-5 hover:border-[#A98B5E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Customers
            </p>
            <span className="p-2 rounded-lg bg-purple-50 text-purple-700">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-semibold text-[#211A16]">
            {customerStats.total}
          </p>
          <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500">
            <span>{customerStats.active} active · {customerStats.blocked} blocked</span>
            <span className="text-purple-700 font-medium">
              {metrics.repeatBuyerRate}% repeat
            </span>
          </div>
        </button>
      </div>

      {/* Row 2: Operations, Payments, Catalog & Alerts KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate("orders")}
          className="text-left bg-white rounded-xl border border-neutral-200 p-4 hover:border-[#A98B5E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Awaiting Dispatch
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {metrics.pendingDispatchCount}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {metrics.inTransitCount} in transit · {metrics.shiprocketDispatched} shipped via courier
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("payments")}
          className="text-left bg-white rounded-xl border border-neutral-200 p-4 hover:border-[#A98B5E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Payment Collected
            </span>
            <CreditCard className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {formatPrice(metrics.collectedRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            COD pending: {formatPrice(metrics.pendingCodCollection)}
            {metrics.failedPaymentsCount > 0 ? ` · ${metrics.failedPaymentsCount} failed` : ""}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("products")}
          className="text-left bg-white rounded-xl border border-neutral-200 p-4 hover:border-[#A98B5E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Catalog & Stock Value
            </span>
            <Package className="w-4 h-4 text-[#211A16]" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {products.length} Products
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {inventoryStats.totalStockUnits} units ({inventoryStats.totalVariants} SKUs) · {formatPrice(inventoryStats.totalInventoryValue)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("inventory")}
          className="text-left bg-white rounded-xl border border-neutral-200 p-4 hover:border-[#A98B5E] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-500 uppercase tracking-wider">
              Stock & Return Alerts
            </span>
            <AlertTriangle
              className={`w-4 h-4 ${
                inventoryStats.lowStockVariants +
                  inventoryStats.outOfStockVariants +
                  metrics.returnCount >
                0
                  ? "text-red-600"
                  : "text-emerald-600"
              }`}
            />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {inventoryStats.lowStockVariants + inventoryStats.outOfStockVariants} Stock Alerts
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {inventoryStats.outOfStockVariants} out of stock · {metrics.returnCount} returns · {metrics.cancelledCount} cancelled
          </p>
        </button>
      </div>

      {/* Row 3: 14-Day Revenue Chart + Order Fulfillment Funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* 14-Day Revenue & Orders Bar Chart */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-neutral-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#211A16]">
                14-Day Revenue Trend
              </h3>
              <p className="text-[11px] text-neutral-500">
                Daily valid order revenue over the last 2 weeks
              </p>
            </div>
            <span className="text-xs font-medium text-[#211A16] bg-neutral-100 px-2.5 py-1 rounded-md">
              14D Total:{" "}
              {formatPrice(
                dailyTrend.days.reduce((s, d) => s + d.revenue, 0)
              )}
            </span>
          </div>

          <div className="h-[190px] flex items-end gap-1.5 sm:gap-2 pt-6 pb-2 border-b border-neutral-100">
            {dailyTrend.days.map((day) => {
              const heightPct =
                day.revenue > 0
                  ? Math.max(8, Math.round((day.revenue / dailyTrend.maxRevenue) * 100))
                  : 3;
              return (
                <div
                  key={day.key}
                  className="group relative flex-1 h-full flex flex-col justify-end items-center"
                >
                  {/* Tooltip */}
                  <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2 -translate-y-full z-10 bg-[#211A16] text-white text-[10px] rounded px-2 py-1 whitespace-nowrap shadow-md">
                    <p className="font-medium">{day.label}</p>
                    <p>
                      {formatPrice(day.revenue)} · {day.orders} order
                      {day.orders === 1 ? "" : "s"}
                    </p>
                  </div>

                  <div
                    style={{ height: `${heightPct}%` }}
                    className={`w-full rounded-t-[4px] transition-all ${
                      day.revenue > 0
                        ? "bg-[#211A16] group-hover:bg-[#A98B5E]"
                        : "bg-neutral-200"
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between mt-2 text-[10px] text-neutral-400">
            <span>{dailyTrend.days[0]?.label}</span>
            <span>{dailyTrend.days[6]?.label}</span>
            <span>{dailyTrend.days[13]?.label}</span>
          </div>
        </div>

        {/* Order Fulfillment Pipeline */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-neutral-200 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[#211A16]">
                  Order Fulfillment Pipeline
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Live distribution across fulfillment stages
                </p>
              </div>
              <Truck className="w-4 h-4 text-neutral-400" />
            </div>

            <div className="space-y-3.5">
              {[
                {
                  label: "Pending / Processing / Packed",
                  count: metrics.pendingDispatchCount,
                  color: "bg-amber-500",
                  icon: Clock,
                },
                {
                  label: "Shipped / Out for Delivery",
                  count: metrics.inTransitCount,
                  color: "bg-blue-500",
                  icon: Truck,
                },
                {
                  label: "Delivered",
                  count: metrics.deliveredCount,
                  color: "bg-emerald-500",
                  icon: CheckCircle2,
                },
                {
                  label: "Returns & RTO",
                  count: metrics.returnCount,
                  color: "bg-purple-500",
                  icon: RotateCcw,
                },
                {
                  label: "Cancelled / Failed",
                  count: metrics.cancelledCount,
                  color: "bg-red-500",
                  icon: XCircle,
                },
              ].map((stage) => {
                const pct =
                  filteredOrders.length > 0
                    ? Math.round((stage.count / filteredOrders.length) * 100)
                    : 0;
                const Icon = stage.icon;
                return (
                  <div key={stage.label}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="flex items-center gap-1.5 text-neutral-700">
                        <Icon className="w-3.5 h-3.5 text-neutral-400" />
                        {stage.label}
                      </span>
                      <span className="font-medium text-[#211A16]">
                        {stage.count}{" "}
                        <span className="text-neutral-400 font-normal">
                          ({pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${stage.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-500">
            <span>Cancel Rate: {metrics.cancelRate}%</span>
            <span>Delivery Success: {metrics.deliveryRate}%</span>
          </div>
        </div>
      </div>

      {/* Row 4: Financial & Payment Split | Size Demand | Top Cities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Payment Split & Financial Summary */}
        <div className="bg-white rounded-xl border border-neutral-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#211A16]">
              Payment & Financial Split
            </h3>
            <CreditCard className="w-4 h-4 text-neutral-400" />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium text-emerald-700">
                Prepaid Online ({onlineSharePct}%)
              </span>
              <span className="font-medium text-amber-700">
                COD ({codSharePct}%)
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-neutral-100 overflow-hidden flex">
              <div
                className="bg-emerald-500 h-full"
                style={{ width: `${onlineSharePct}%` }}
              />
              <div
                className="bg-amber-500 h-full"
                style={{ width: `${codSharePct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-neutral-500 mt-1.5">
              <span>
                {metrics.onlineOrdersCount} orders · {formatPrice(metrics.onlineRevenue)}
              </span>
              <span>
                {metrics.codOrdersCount} orders · {formatPrice(metrics.codRevenue)}
              </span>
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-100 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Items Subtotal</span>
              <span className="font-medium text-[#211A16]">
                {formatPrice(metrics.totalSubtotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Shipping & COD Fees</span>
              <span className="font-medium text-[#211A16]">
                {formatPrice(metrics.totalShipping)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">GST / Tax Recorded</span>
              <span className="font-medium text-[#211A16]">
                {formatPrice(metrics.totalTax)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Coupon Discounts</span>
              <span className="font-medium text-red-600">
                -{formatPrice(metrics.totalDiscounts)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Refunds Issued</span>
              <span className="font-medium text-red-600">
                -{formatPrice(metrics.totalRefunds)}
              </span>
            </div>
          </div>
        </div>

        {/* T-Shirt Size Demand */}
        <div className="bg-white rounded-xl border border-neutral-200 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[#211A16]">
                  T-Shirt Size Demand
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Units sold per size ({productAndGeoBreakdown.totalSizeUnits} total)
                </p>
              </div>
              <Layers className="w-4 h-4 text-neutral-400" />
            </div>

            <div className="space-y-3">
              {productAndGeoBreakdown.sizeDistribution.map((row) => (
                <div key={row.size} className="flex items-center gap-3">
                  <span className="w-8 text-xs font-semibold text-[#211A16]">
                    {row.size}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#211A16]"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                  <span className="w-16 text-right text-xs text-neutral-600">
                    {row.units}{" "}
                    <span className="text-neutral-400">({row.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-500">
            <span>Avg Product Rating: ★ {inventoryStats.avgRating}</span>
            <span>{inventoryStats.totalReviews} reviews</span>
          </div>
        </div>

        {/* Top Cities & Coupon Redemptions */}
        <div className="bg-white rounded-xl border border-neutral-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#211A16]">
              Top Delivery Cities
            </h3>
            <MapPin className="w-4 h-4 text-neutral-400" />
          </div>

          {productAndGeoBreakdown.topCities.length === 0 ? (
            <p className="text-xs text-neutral-400 py-4 text-center">
              No city order data in this period yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {productAndGeoBreakdown.topCities.map((geo) => (
                <div
                  key={`${geo.city}-${geo.state}`}
                  className="flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-medium text-[#211A16]">{geo.city}</p>
                    {geo.state && (
                      <p className="text-[10px] text-neutral-400">{geo.state}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-[#211A16]">
                      {formatPrice(geo.revenue)}
                    </p>
                    <p className="text-[10px] text-neutral-400">
                      {geo.orders} order{geo.orders === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-neutral-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#211A16] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#A98B5E]" />
                Coupon Performance
              </span>
              <span className="text-[11px] text-neutral-500">
                {metrics.ordersWithCouponCount} used
              </span>
            </div>
            {metrics.topCoupons.length === 0 ? (
              <p className="text-[11px] text-neutral-400">
                No coupons redeemed in this range ({activeCouponsCount} active).
              </p>
            ) : (
              <div className="space-y-1.5">
                {metrics.topCoupons.map((c) => (
                  <div
                    key={c.code}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <span className="font-mono font-semibold text-[#211A16] bg-neutral-100 px-1.5 py-0.5 rounded">
                      {c.code}
                    </span>
                    <span className="text-neutral-600">
                      {c.uses}× · -{formatPrice(c.discount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 5: Top Selling Products + Inventory Health & Category Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Top Selling Products */}
        <div className="xl:col-span-7 bg-white rounded-xl border border-neutral-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#211A16] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#A98B5E]" />
                Top Selling Products
              </h3>
              <p className="text-[11px] text-neutral-500">
                Ranked by revenue generated in selected period
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("products")}
              className="text-[11px] font-medium text-[#211A16] hover:text-[#A98B5E] inline-flex items-center gap-1 cursor-pointer"
            >
              Manage Catalog <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {productAndGeoBreakdown.topProducts.length === 0 ? (
            <p className="text-xs text-neutral-400 py-8 text-center">
              No product sales recorded in this period yet.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {productAndGeoBreakdown.topProducts.map((item, idx) => (
                <div
                  key={item.productId}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-xs font-semibold text-neutral-400">
                      #{idx + 1}
                    </span>
                    {item.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-9 h-9 rounded object-cover border border-neutral-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded bg-neutral-100 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#211A16] truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {item.units} unit{item.units === 1 ? "" : "s"} sold
                        {item.stockLeft !== null
                          ? ` · ${item.stockLeft} in stock`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#211A16] shrink-0">
                    {formatPrice(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category Stock & Low Stock Watchlist */}
        <div className="xl:col-span-5 bg-white rounded-xl border border-neutral-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#211A16]">
                Inventory & Category Health
              </h3>
              <p className="text-[11px] text-neutral-500">
                {inventoryStats.featuredCount} featured · {inventoryStats.bestSellerCount} best sellers
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="text-[11px] font-medium text-[#211A16] hover:text-[#A98B5E] inline-flex items-center gap-1 cursor-pointer"
            >
              Ledger <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Categories breakdown */}
          <div className="space-y-2">
            {inventoryStats.categories.map((cat) => (
              <div
                key={cat.slug}
                className="flex items-center justify-between text-xs bg-neutral-50 rounded-lg px-3 py-2"
              >
                <div>
                  <span className="font-medium text-[#211A16] capitalize">
                    {cat.slug.replace(/-/g, " ")}
                  </span>
                  <span className="text-[11px] text-neutral-400 ml-2">
                    ({cat.products} item{cat.products === 1 ? "" : "s"})
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-medium text-[#211A16]">
                    {cat.units} units
                  </span>
                  <span className="text-[10px] text-neutral-400 ml-2">
                    {formatPrice(cat.value)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Low / Out of stock SKUs */}
          <div className="pt-3 border-t border-neutral-100">
            <p className="text-xs font-semibold text-[#211A16] mb-2">
              Low / Out-of-Stock SKUs
            </p>
            {inventoryStats.lowStockList.length === 0 ? (
              <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                All {inventoryStats.totalVariants} SKU variants are well stocked.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                {inventoryStats.lowStockList.map((row) => (
                  <div
                    key={row.sku}
                    className="flex items-center justify-between text-[11px] border border-neutral-100 rounded px-2.5 py-1.5"
                  >
                    <span className="truncate text-neutral-700">
                      <strong className="text-[#211A16]">{row.productName}</strong>{" "}
                      ({row.color} · {row.size})
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold shrink-0 ml-2 ${
                        row.inventory <= 0
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {row.inventory <= 0 ? "OUT" : `${row.inventory} left`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 6: Recent Orders Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#211A16]">
              Recent Orders
            </h3>
            <p className="text-[11px] text-neutral-500">
              Latest customer orders across the store
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("orders")}
            className="text-xs font-medium text-[#211A16] hover:text-[#A98B5E] inline-flex items-center gap-1 cursor-pointer"
          >
            View All Orders <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <p className="text-xs text-neutral-400 py-8 text-center">
            No orders placed yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 text-[10px] uppercase tracking-wider text-neutral-500 border-b border-neutral-100">
                <tr>
                  <th className="px-5 py-2.5">Order</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Items</th>
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-5 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {recentOrders.map((order) => {
                  const qty = order.items.reduce(
                    (s, it) => s + (it.quantity || 0),
                    0
                  );
                  return (
                    <tr
                      key={order.id}
                      onClick={() => onNavigate("orders")}
                      className="hover:bg-neutral-50/80 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3 font-mono font-semibold text-[#211A16]">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#211A16]">
                          {order.shippingAddress?.fullName || "Customer"}
                        </p>
                        <p className="text-[10px] text-neutral-400">
                          {order.shippingAddress?.city}
                          {order.shippingAddress?.state
                            ? `, ${order.shippingAddress.state}`
                            : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-neutral-600">
                        {qty} item{qty === 1 ? "" : "s"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="uppercase text-[10px] font-semibold text-neutral-700">
                          {order.paymentMethod}
                        </span>
                        <span className="block text-[10px] text-neutral-400 capitalize">
                          {order.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium border capitalize ${statusBadgeClass(
                            order.status
                          )}`}
                        >
                          {order.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                        {formatShortDate(order.createdAt)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-[#211A16]">
                        {formatPrice(order.total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Row 7: Store Modules Quick Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            label: "Active Coupons",
            value: `${activeCouponsCount} / ${coupons.length}`,
            icon: Tag,
            tab: "coupons",
          },
          {
            label: "Active Banners",
            value: `${activeBannersCount} / ${banners.length}`,
            icon: ImageIcon,
            tab: "banners",
          },
          {
            label: "Customer Messages",
            value: String(messages.length),
            icon: Mail,
            tab: "messages",
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="flex items-center justify-between bg-white rounded-xl border border-neutral-200 px-4 py-3 hover:border-[#A98B5E] transition-colors cursor-pointer text-left"
            >
              <div>
                <p className="text-[10px] uppercase tracking-wider text-neutral-500">
                  {item.label}
                </p>
                <p className="text-base font-semibold text-[#211A16] mt-0.5">
                  {item.value}
                </p>
              </div>
              <Icon className="w-4 h-4 text-neutral-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
