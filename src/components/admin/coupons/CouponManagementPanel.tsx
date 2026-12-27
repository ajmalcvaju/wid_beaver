"use client";

import React, { useMemo, useState } from "react";
import {
  Tag,
  Plus,
  Search,
  Pencil,
  Trash2,
  Copy,
  Check,
  X,
  Calendar,
  Percent,
  IndianRupee,
  CheckCircle2,
  PauseCircle,
  Clock,
  Sparkles,
} from "lucide-react";
import { saveCoupon, deleteCoupon } from "@/lib/firebase/firestore";
import { formatPrice } from "@/lib/format";
import type { Coupon, CouponProductScope, Order, Product } from "@/types/ecommerce";

interface CouponManagementPanelProps {
  coupons: Coupon[];
  orders: Order[];
  products: Product[];
  onCouponsChanged: (next: Coupon[]) => void;
  onRefreshStoreCoupons: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type CouponStatusFilter = "ALL" | "ACTIVE" | "PAUSED" | "EXPIRED";

function isCouponExpired(coupon: Coupon): boolean {
  if (!coupon.expiresAt) return false;
  const dt = new Date(coupon.expiresAt);
  if (Number.isNaN(dt.getTime())) return false;
  // Treat YYYY-MM-DD as valid through end of that day
  if (/^\d{4}-\d{2}-\d{2}$/.test(coupon.expiresAt)) {
    dt.setHours(23, 59, 59, 999);
  }
  return dt.getTime() < Date.now();
}

function toDateInputValue(iso?: string): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function formatExpiryDate(iso?: string): string {
  if (!iso) return "No expiry";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function CouponManagementPanel({
  coupons,
  orders,
  products,
  onCouponsChanged,
  onRefreshStoreCoupons,
  onNotify,
}: CouponManagementPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CouponStatusFilter>("ALL");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percentage" | "fixed">("percentage");
  const [value, setValue] = useState("10");
  const [minOrderAmount, setMinOrderAmount] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [description, setDescription] = useState("");
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [repeatCustomersOnly, setRepeatCustomersOnly] = useState(false);
  const [productScope, setProductScope] = useState<CouponProductScope>("all");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Live usage & total discount per coupon code from orders
  const usageMap = useMemo(() => {
    const map = new Map<string, { uses: number; totalDiscount: number }>();
    orders.forEach((o) => {
      if (!o.couponCode) return;
      if (o.status === "cancelled" || o.status === "payment_failed") return;
      const key = o.couponCode.trim().toUpperCase();
      const cur = map.get(key) || { uses: 0, totalDiscount: 0 };
      cur.uses += 1;
      cur.totalDiscount += o.discount || 0;
      map.set(key, cur);
    });
    return map;
  }, [orders]);

  // Summary KPIs
  const summary = useMemo(() => {
    let activeValid = 0;
    let paused = 0;
    let expired = 0;
    coupons.forEach((c) => {
      if (isCouponExpired(c)) {
        expired += 1;
      } else if (c.active) {
        activeValid += 1;
      } else {
        paused += 1;
      }
    });
    let totalRedemptions = 0;
    let totalDiscountGiven = 0;
    usageMap.forEach((u) => {
      totalRedemptions += u.uses;
      totalDiscountGiven += u.totalDiscount;
    });
    return {
      total: coupons.length,
      activeValid,
      paused,
      expired,
      totalRedemptions,
      totalDiscountGiven,
    };
  }, [coupons, usageMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((c) => {
      const expired = isCouponExpired(c);
      if (statusFilter === "ACTIVE" && (!c.active || expired)) return false;
      if (statusFilter === "PAUSED" && (c.active || expired)) return false;
      if (statusFilter === "EXPIRED" && !expired) return false;
      if (
        q &&
        !c.code.toLowerCase().includes(q) &&
        !(c.description || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [coupons, search, statusFilter]);

  function openCreateModal() {
    setEditingId(null);
    setCode("");
    setType("percentage");
    setValue("10");
    setMinOrderAmount("");
    setMaxDiscount("");
    setUsageLimit("");
    setExpiresAt("");
    setDescription("");
    setFirstOrderOnly(false);
    setRepeatCustomersOnly(false);
    setProductScope("all");
    setSelectedProductIds([]);
    setProductSearch("");
    setActive(true);
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(c: Coupon) {
    setEditingId(c.id);
    setCode(c.code);
    setType(c.type);
    setValue(String(c.value));
    setMinOrderAmount(c.minOrderAmount ? String(c.minOrderAmount) : "");
    setMaxDiscount(c.maxDiscount ? String(c.maxDiscount) : "");
    setUsageLimit(c.usageLimit ? String(c.usageLimit) : "");
    setExpiresAt(toDateInputValue(c.expiresAt));
    setDescription(c.description || "");
    setFirstOrderOnly(Boolean(c.firstOrderOnly));
    setRepeatCustomersOnly(Boolean(c.repeatCustomersOnly));
    setProductScope(c.productScope || "all");
    setSelectedProductIds(c.applicableProductIds || []);
    setProductSearch("");
    setActive(c.active);
    setFormError("");
    setModalOpen(true);
  }

  function toggleProductSelection(productId: string) {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }

  const filteredModalProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.category || "").toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  async function handleSaveCoupon(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    const cleanCode = code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "");
    if (!cleanCode || cleanCode.length < 3) {
      setFormError("Coupon code must be at least 3 letters/numbers (e.g. WILD15).");
      return;
    }

    const duplicate = coupons.find(
      (c) => c.code.toUpperCase() === cleanCode && c.id !== editingId
    );
    if (duplicate) {
      setFormError(`Coupon code "${cleanCode}" already exists.`);
      return;
    }

    const numValue = Number(value);
    if (!Number.isFinite(numValue) || numValue <= 0) {
      setFormError("Discount value must be greater than 0.");
      return;
    }
    if (type === "percentage" && numValue > 100) {
      setFormError("Percentage discount cannot exceed 100%.");
      return;
    }

    const minOrderNum = minOrderAmount.trim() ? Number(minOrderAmount) : undefined;
    if (minOrderNum !== undefined && (!Number.isFinite(minOrderNum) || minOrderNum < 0)) {
      setFormError("Minimum order amount must be 0 or greater.");
      return;
    }

    const maxDiscNum =
      type === "percentage" && maxDiscount.trim() ? Number(maxDiscount) : undefined;
    if (maxDiscNum !== undefined && (!Number.isFinite(maxDiscNum) || maxDiscNum <= 0)) {
      setFormError("Max discount cap must be greater than ₹0.");
      return;
    }

    const limitNum = usageLimit.trim() ? Math.trunc(Number(usageLimit)) : undefined;
    if (limitNum !== undefined && (!Number.isFinite(limitNum) || limitNum <= 0)) {
      setFormError("Usage limit must be at least 1.");
      return;
    }

    if (productScope !== "all" && selectedProductIds.length === 0) {
      setFormError(
        productScope === "selected"
          ? "Please select at least 1 product this coupon applies to."
          : "Please select at least 1 product to exclude from this coupon."
      );
      return;
    }

    const now = new Date().toISOString();
    const existing = editingId ? coupons.find((c) => c.id === editingId) : null;

    const payload: Coupon = {
      id: editingId || `cpn-${Date.now()}`,
      code: cleanCode,
      type,
      value: numValue,
      ...(minOrderNum && minOrderNum > 0 ? { minOrderAmount: minOrderNum } : {}),
      ...(maxDiscNum && maxDiscNum > 0 ? { maxDiscount: maxDiscNum } : {}),
      ...(limitNum && limitNum > 0 ? { usageLimit: limitNum } : {}),
      ...(expiresAt.trim() ? { expiresAt: expiresAt.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(firstOrderOnly ? { firstOrderOnly: true } : {}),
      ...(repeatCustomersOnly ? { repeatCustomersOnly: true } : {}),
      productScope,
      applicableProductIds: productScope === "all" ? [] : selectedProductIds,
      active,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    setSaving(true);
    try {
      await saveCoupon(payload);
      const next = editingId
        ? coupons.map((c) => (c.id === editingId ? payload : c))
        : [payload, ...coupons];
      onCouponsChanged(next);
      await onRefreshStoreCoupons();
      setModalOpen(false);
      onNotify(
        editingId
          ? `Updated coupon ${payload.code}`
          : `Created coupon ${payload.code}`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save coupon."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(c: Coupon) {
    const updated: Coupon = {
      ...c,
      active: !c.active,
      updatedAt: new Date().toISOString(),
    };
    await saveCoupon(updated);
    onCouponsChanged(coupons.map((item) => (item.id === c.id ? updated : item)));
    await onRefreshStoreCoupons();
    onNotify(`Coupon ${c.code} ${updated.active ? "activated" : "paused"}`);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCoupon(deleteTarget.id);
      onCouponsChanged(coupons.filter((c) => c.id !== deleteTarget.id));
      await onRefreshStoreCoupons();
      onNotify(`Deleted coupon ${deleteTarget.code}`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function handleCopyCode(c: Coupon) {
    navigator.clipboard?.writeText(c.code).catch(() => {});
    setCopiedId(c.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl border border-neutral-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#211A16] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#A98B5E]" />
            Coupon &amp; Promo Code Management
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Create, edit, schedule, pause, and track discount codes across your store.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#211A16] text-white text-xs font-medium uppercase tracking-wider hover:bg-neutral-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Coupon
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-500">
            <span>Total Coupons</span>
            <Tag className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {summary.total}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            {summary.paused} paused · {summary.expired} expired
          </p>
        </div>

        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-500">
            <span>Active &amp; Live</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-emerald-700">
            {summary.activeValid}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Shown in storefront offers
          </p>
        </div>

        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-500">
            <span>Total Redemptions</span>
            <Sparkles className="w-4 h-4 text-[#A98B5E]" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {summary.totalRedemptions}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Orders using promo codes
          </p>
        </div>

        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-neutral-500">
            <span>Discounts Given</span>
            <IndianRupee className="w-4 h-4 text-purple-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {formatPrice(summary.totalDiscountGiven)}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Across valid orders
          </p>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white rounded-xl border border-neutral-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by coupon code or description..."
            className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "ALL", label: `All (${coupons.length})` },
              { id: "ACTIVE", label: `Active (${summary.activeValid})` },
              { id: "PAUSED", label: `Paused (${summary.paused})` },
              { id: "EXPIRED", label: `Expired (${summary.expired})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                statusFilter === f.id
                  ? "bg-[#211A16] text-white border-[#211A16]"
                  : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Coupons Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 text-center text-sm text-neutral-500">
            <Tag className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
            No coupons match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Coupon Code</th>
                  <th className="px-4 py-3">Discount</th>
                  <th className="px-4 py-3">Min Order</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filtered.map((c) => {
                  const expired = isCouponExpired(c);
                  const usage = usageMap.get(c.code.toUpperCase()) || {
                    uses: 0,
                    totalDiscount: 0,
                  };
                  return (
                    <tr key={c.id} className="hover:bg-neutral-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#211A16] bg-neutral-100 px-2 py-0.5 rounded">
                            {c.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(c)}
                            title="Copy code"
                            className="p-1 text-neutral-400 hover:text-[#211A16] cursor-pointer"
                          >
                            {copiedId === c.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {c.firstOrderOnly && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9.5px] font-semibold uppercase tracking-wide">
                              1st Order
                            </span>
                          )}
                          {c.repeatCustomersOnly && (
                            <span className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-800 text-[9.5px] font-semibold uppercase tracking-wide">
                              Repeat Customers
                            </span>
                          )}
                          {c.productScope === "selected" && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[9.5px] font-semibold uppercase tracking-wide">
                              {c.applicableProductIds?.length || 0} Selected
                            </span>
                          )}
                          {c.productScope === "exclude" && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-700 text-[9.5px] font-semibold uppercase tracking-wide">
                              Except {c.applicableProductIds?.length || 0}
                            </span>
                          )}
                        </div>
                        {c.description && (
                          <p className="text-[11px] text-neutral-500 mt-0.5 max-w-[220px] truncate">
                            {c.description}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span className="font-semibold text-[#211A16]">
                          {c.type === "percentage"
                            ? `${c.value}% OFF`
                            : `${formatPrice(c.value)} OFF`}
                        </span>
                        {c.type === "percentage" && c.maxDiscount && (
                          <span className="block text-[10px] text-neutral-500">
                            Max cap: {formatPrice(c.maxDiscount)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-neutral-600">
                        {c.minOrderAmount
                          ? formatPrice(c.minOrderAmount)
                          : "No min"}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            expired ? "text-red-600 font-medium" : "text-neutral-600"
                          }`}
                        >
                          <Calendar className="w-3 h-3 text-neutral-400" />
                          {formatExpiryDate(c.expiresAt)}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-medium text-[#211A16]">
                          {usage.uses}
                          {c.usageLimit ? ` / ${c.usageLimit}` : ""} used
                        </p>
                        {usage.totalDiscount > 0 && (
                          <p className="text-[10px] text-neutral-500">
                            -{formatPrice(usage.totalDiscount)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {expired ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            <Clock className="w-3 h-3" />
                            Expired
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(c)}
                            title="Click to toggle Active / Paused"
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border cursor-pointer transition-colors ${
                              c.active
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                : "bg-neutral-100 text-neutral-600 border-neutral-200 hover:bg-neutral-200"
                            }`}
                          >
                            {c.active ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" /> Active
                              </>
                            ) : (
                              <>
                                <PauseCircle className="w-3 h-3" /> Paused
                              </>
                            )}
                          </button>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-200 rounded-md text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            className="p-1.5 border border-neutral-200 rounded-md text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete coupon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Coupon Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !saving && setModalOpen(false)}
          />
          <form
            onSubmit={handleSaveCoupon}
            noValidate
            className="relative w-full max-w-[520px] bg-white rounded-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-base text-[#211A16]">
                  {editingId ? `Edit Coupon — ${code.toUpperCase()}` : "Create New Coupon"}
                </h3>
                <p className="text-xs text-neutral-500">
                  Configure discount rules, minimum order, and validity period.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block text-neutral-600 mb-1">
                  Coupon Code *
                </label>
                <input
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.toUpperCase().replace(/\s+/g, ""))
                  }
                  placeholder="e.g. WILD15, FIRST200, FESTIVE20"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg font-mono uppercase text-sm"
                />
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Discount Type *
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setType("percentage")}
                    className={`py-2 px-2.5 rounded-lg border font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                      type === "percentage"
                        ? "bg-[#211A16] text-white border-[#211A16]"
                        : "bg-white text-neutral-700 border-neutral-300"
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5" /> % Off
                  </button>
                  <button
                    type="button"
                    onClick={() => setType("fixed")}
                    className={`py-2 px-2.5 rounded-lg border font-medium inline-flex items-center justify-center gap-1 cursor-pointer ${
                      type === "fixed"
                        ? "bg-[#211A16] text-white border-[#211A16]"
                        : "bg-white text-neutral-700 border-neutral-300"
                    }`}
                  >
                    <IndianRupee className="w-3.5 h-3.5" /> Flat ₹
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Discount Value ({type === "percentage" ? "%" : "₹"}) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={type === "percentage" ? 100 : undefined}
                  step="any"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={type === "percentage" ? "15" : "200"}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Minimum Order Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minOrderAmount}
                  onChange={(e) => setMinOrderAmount(e.target.value)}
                  placeholder="Optional (e.g. 999)"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              {type === "percentage" ? (
                <div>
                  <label className="block text-neutral-600 mb-1">
                    Max Discount Cap (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={maxDiscount}
                    onChange={(e) => setMaxDiscount(e.target.value)}
                    placeholder="Optional (e.g. 500)"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-neutral-600 mb-1">
                    Usage Limit (Optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    placeholder="Unlimited if blank"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-neutral-600 mb-1">
                  Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              {type === "percentage" && (
                <div>
                  <label className="block text-neutral-600 mb-1">
                    Usage Limit (Optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    placeholder="Unlimited if blank"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block text-neutral-600 mb-1">
                  Offer Description (Optional)
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Flat 15% off on orders above ₹1,499"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              {/* Product Applicability Scope */}
              <div className="sm:col-span-2 pt-1 space-y-2">
                <label className="block text-neutral-700 font-medium">
                  Applicable Products *
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "all", label: "All Products" },
                      { id: "selected", label: "Selected Products" },
                      { id: "exclude", label: "Except Selected" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setProductScope(opt.id)}
                      className={`py-2 px-2 rounded-lg border text-[11px] font-medium text-center cursor-pointer transition-colors ${
                        productScope === opt.id
                          ? "bg-[#211A16] text-white border-[#211A16]"
                          : "bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {productScope !== "all" && (
                  <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-neutral-700">
                        {productScope === "selected"
                          ? `Choose products eligible for this coupon (${selectedProductIds.length} selected)`
                          : `Choose products to EXCLUDE from this coupon (${selectedProductIds.length} excluded)`}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedProductIds(products.map((p) => p.id))
                          }
                          className="text-[#211A16] underline cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedProductIds([])}
                          className="text-neutral-500 underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Search products..."
                        className="w-full pl-8 pr-3 py-1.5 bg-white border border-neutral-300 rounded-md text-xs"
                      />
                    </div>

                    {filteredModalProducts.length === 0 ? (
                      <p className="text-[11px] text-neutral-500 text-center py-3">
                        No products found.
                      </p>
                    ) : (
                      <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                        {filteredModalProducts.map((p) => {
                          const checked = selectedProductIds.includes(p.id);
                          return (
                            <label
                              key={p.id}
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-md border cursor-pointer transition-colors ${
                                checked
                                  ? "bg-white border-[#211A16]"
                                  : "bg-white/70 border-neutral-200 hover:bg-white"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleProductSelection(p.id)}
                                className="w-3.5 h-3.5 accent-[#211A16] shrink-0"
                              />
                              {p.images?.[0] && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={p.images[0]}
                                  alt={p.name}
                                  className="w-7 h-8 rounded object-cover border border-neutral-200 shrink-0"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-[11.5px] font-medium text-[#211A16] truncate">
                                  {p.name}
                                </p>
                                <p className="text-[10px] text-neutral-500">
                                  {formatPrice(p.price)}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <label className="sm:col-span-2 inline-flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={firstOrderOnly}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFirstOrderOnly(checked);
                    if (checked) setRepeatCustomersOnly(false);
                  }}
                  className="w-4 h-4 accent-[#211A16]"
                />
                <span className="font-medium text-neutral-800">
                  Available only for first order (new customers with 0 previous orders)
                </span>
              </label>

              <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={repeatCustomersOnly}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRepeatCustomersOnly(checked);
                    if (checked) setFirstOrderOnly(false);
                  }}
                  className="w-4 h-4 accent-[#211A16]"
                />
                <span className="font-medium text-neutral-800">
                  Available only for previously purchased customers (repeat customers with 1+ orders)
                </span>
              </label>

              <label className="sm:col-span-2 inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-[#211A16]"
                />
                <span className="font-medium text-neutral-800">
                  Active immediately (visible in Available Offers &amp; usable at Checkout)
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-[#211A16] text-white rounded-lg text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingId
                  ? "Update Coupon"
                  : "Create Coupon"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !deleting && setDeleteTarget(null)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="font-semibold text-base text-[#211A16]">
              Delete Coupon {deleteTarget.code}?
            </h3>
            <p className="text-xs text-neutral-600">
              Customers will no longer be able to apply{" "}
              <strong className="font-mono">{deleteTarget.code}</strong> at checkout. Existing past orders will not be affected.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 cursor-pointer disabled:opacity-60"
              >
                {deleting ? "Deleting..." : "Delete Coupon"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
