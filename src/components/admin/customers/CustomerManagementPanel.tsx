"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Eye,
  Ban,
  CheckCircle2,
  Trash2,
  X,
  BadgeCheck,
  TrendingUp,
  Clock,
} from "lucide-react";
import type { Order, PaymentRecord, UserProfile } from "@/types/ecommerce";
import { computeCustomerAnalytics } from "@/lib/customers/analytics";
import { adminManageCustomerClient } from "@/lib/firebase/customers";
import { formatPrice } from "@/lib/format";

interface CustomerManagementPanelProps {
  customers: UserProfile[];
  orders: Order[];
  payments: PaymentRecord[];
  adminUid: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const PAGE_SIZE = 10;

export function CustomerManagementPanel({
  customers,
  orders,
  payments,
  adminUid,
  onRefresh,
  onNotify,
}: CustomerManagementPanelProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "active" | "blocked" | "new" | "repeat" | "with_orders" | "no_orders"
  >("all");
  const [sortBy, setSortBy] = useState<"recent" | "spent" | "orders">("recent");
  const [page, setPage] = useState(1);

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<UserProfile | null>(null);
  const [blockReason, setBlockReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const enriched = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return customers
      .filter((c) => c.accountStatus !== "deleted")
      .map((c) => {
        const custOrders = orders.filter((o) => o.userId === c.uid);
        const custPayments = payments.filter((p) => p.customerId === c.uid);
        const analytics = computeCustomerAnalytics(c, custOrders, custPayments);
        const isNew = Date.parse(c.createdAt) >= thirtyDaysAgo;
        return { customer: c, orders: custOrders, payments: custPayments, analytics, isNew };
      });
  }, [customers, orders, payments]);

  const stats = useMemo(() => {
    return {
      total: enriched.length,
      active: enriched.filter((e) => e.customer.accountStatus !== "blocked").length,
      blocked: enriched.filter((e) => e.customer.accountStatus === "blocked").length,
      newCount: enriched.filter((e) => e.isNew).length,
      withOrders: enriched.filter((e) => e.analytics.totalOrders > 0).length,
      noOrders: enriched.filter((e) => e.analytics.totalOrders === 0).length,
      repeat: enriched.filter((e) => e.analytics.isRepeatCustomer).length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    let list = [...enriched];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.customer.displayName.toLowerCase().includes(q) ||
          (e.customer.phone || "").toLowerCase().includes(q) ||
          (e.customer.email || "").toLowerCase().includes(q) ||
          e.customer.uid.toLowerCase().includes(q)
      );
    }
    if (filter === "active")
      list = list.filter((e) => e.customer.accountStatus !== "blocked");
    if (filter === "blocked")
      list = list.filter((e) => e.customer.accountStatus === "blocked");
    if (filter === "new") list = list.filter((e) => e.isNew);
    if (filter === "repeat")
      list = list.filter((e) => e.analytics.isRepeatCustomer);
    if (filter === "with_orders")
      list = list.filter((e) => e.analytics.totalOrders > 0);
    if (filter === "no_orders")
      list = list.filter((e) => e.analytics.totalOrders === 0);

    if (sortBy === "spent") {
      list.sort(
        (a, b) =>
          b.analytics.totalPurchaseAmount - a.analytics.totalPurchaseAmount
      );
    } else if (sortBy === "orders") {
      list.sort((a, b) => b.analytics.totalOrders - a.analytics.totalOrders);
    } else {
      list.sort((a, b) =>
        (b.customer.createdAt || "").localeCompare(a.customer.createdAt || "")
      );
    }
    return list;
  }, [enriched, search, filter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedEntry = enriched.find((e) => e.customer.uid === selectedUid) || null;

  async function handleConfirmBlock() {
    if (!blockTarget) return;
    await adminManageCustomerClient({
      uid: blockTarget.uid,
      action: "block",
      reason: blockReason.trim() || "Blocked by administrator",
      adminUid,
    });
    setBlockTarget(null);
    setBlockReason("");
    await onRefresh();
    onNotify(`Blocked customer ${blockTarget.displayName}`);
  }

  async function handleUnblock(c: UserProfile) {
    await adminManageCustomerClient({
      uid: c.uid,
      action: "unblock",
      reason: "Unblocked by administrator",
      adminUid,
    });
    await onRefresh();
    onNotify(`Unblocked customer ${c.displayName}`);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    await adminManageCustomerClient({
      uid: deleteTarget.uid,
      action: "delete",
      reason: "Permanent deletion requested by admin",
      adminUid,
    });
    setDeleteTarget(null);
    setDeleteConfirmText("");
    setSelectedUid(null);
    await onRefresh();
    onNotify("Customer permanently deleted & historical orders anonymized.");
  }

  return (
    <div className="space-y-5">
      {/* 7 Customer Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: "Total", value: stats.total },
          { label: "Active", value: stats.active },
          { label: "Blocked", value: stats.blocked },
          { label: "New (30d)", value: stats.newCount },
          { label: "With Orders", value: stats.withOrders },
          { label: "No Orders", value: stats.noOrders },
          { label: "Repeat", value: stats.repeat },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white rounded-xl border border-neutral-200 p-4"
          >
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">
              {s.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-neutral-900">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-neutral-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, mobile number, email, or customer ID..."
            className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
          />
        </div>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as typeof filter);
            setPage(1);
          }}
          className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
        >
          <option value="all">All Customers</option>
          <option value="active">Active Customers</option>
          <option value="blocked">Blocked Customers</option>
          <option value="new">New Customers (30d)</option>
          <option value="repeat">Repeat Customers</option>
          <option value="with_orders">With Orders</option>
          <option value="no_orders">Without Orders</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
        >
          <option value="recent">Sort: Newest</option>
          <option value="spent">Sort: Total Spent</option>
          <option value="orders">Sort: Total Orders</option>
        </select>
      </div>

      {/* Customer Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        {paginated.length === 0 ? (
          <p className="py-14 text-center text-sm text-neutral-500">
            No customers found. Customers who register via WhatsApp OTP appear here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-[11px] uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Mobile / Email</th>
                  <th className="px-4 py-3">Registered</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Total Spent</th>
                  <th className="px-4 py-3">Last Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {paginated.map(({ customer: c, analytics }) => {
                  const blocked = c.accountStatus === "blocked";
                  return (
                    <tr key={c.uid} className="hover:bg-neutral-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-neutral-900">
                          {c.displayName}
                        </p>
                        <p className="text-[10px] text-neutral-400 font-mono">
                          {c.uid}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-neutral-800">
                          {c.phone || "—"}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {c.email || "No email"}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                        {new Date(c.createdAt).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {analytics.totalOrders}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {formatPrice(analytics.totalPurchaseAmount)}
                      </td>
                      <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                        {analytics.mostRecentPurchaseDate
                          ? new Date(
                              analytics.mostRecentPurchaseDate
                            ).toLocaleDateString("en-IN")
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${
                            blocked
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}
                        >
                          {blocked ? "blocked" : "active"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => setSelectedUid(c.uid)}
                          title="View Customer Profile & Analytics"
                          className="p-1.5 rounded hover:bg-neutral-100 text-neutral-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 inline" />
                        </button>
                        {blocked ? (
                          <button
                            type="button"
                            onClick={() => handleUnblock(c)}
                            title="Unblock Customer"
                            className="p-1.5 rounded hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 inline" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBlockTarget(c)}
                            title="Block Customer"
                            className="p-1.5 rounded hover:bg-amber-50 text-amber-700 cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5 inline" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          title="Delete Customer Permanently"
                          className="p-1.5 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-neutral-200 flex items-center justify-between text-xs">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-1.5">
              {Array.from({ length: totalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPage(idx + 1)}
                  className={`w-7 h-7 rounded border cursor-pointer ${
                    page === idx + 1
                      ? "bg-[#211A16] text-white"
                      : "bg-white text-neutral-700"
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Customer Details & Analytics Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSelectedUid(null)}
          />
          <div className="relative w-full max-w-[920px] max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h3 className="font-semibold text-lg text-neutral-900 flex items-center gap-2">
                  {selectedEntry.customer.displayName}
                  {selectedEntry.customer.phoneVerified && (
                    <BadgeCheck className="w-4 h-4 text-emerald-600" />
                  )}
                </h3>
                <p className="text-xs text-neutral-500">
                  UID: <code>{selectedEntry.customer.uid}</code> ·{" "}
                  {selectedEntry.customer.phone || "No phone"} ·{" "}
                  {selectedEntry.customer.email || "No email"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUid(null)}
                className="p-1 rounded hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* A. Purchase Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: "Total Orders", value: selectedEntry.analytics.totalOrders },
                {
                  label: "Total Spent",
                  value: formatPrice(selectedEntry.analytics.totalPurchaseAmount),
                },
                {
                  label: "Paid Amount",
                  value: formatPrice(selectedEntry.analytics.totalPaidAmount),
                },
                {
                  label: "Pending Amt",
                  value: formatPrice(selectedEntry.analytics.totalPendingAmount),
                },
                {
                  label: "Avg Order Value",
                  value: formatPrice(selectedEntry.analytics.averageOrderValue),
                },
              ].map((m) => (
                <div
                  key={m.label}
                  className="p-3 rounded-xl bg-neutral-50 border border-neutral-200"
                >
                  <p className="text-[10px] uppercase text-neutral-500">{m.label}</p>
                  <p className="mt-1 text-base font-semibold text-neutral-900">
                    {m.value}
                  </p>
                </div>
              ))}
            </div>

            {/* B. Customer Purchase Analytics */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-neutral-200 space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#A98B5E]" />
                  Most Purchased Products
                </h4>
                {selectedEntry.analytics.topProducts.length === 0 ? (
                  <p className="text-xs text-neutral-500">No purchases yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {selectedEntry.analytics.topProducts.slice(0, 5).map((tp) => (
                      <div
                        key={tp.productId}
                        className="flex items-center justify-between py-1 border-b border-neutral-100 last:border-b-0"
                      >
                        <span className="font-medium text-neutral-900">
                          {tp.name}
                        </span>
                        <span className="text-neutral-600">
                          {tp.quantity} unit(s) · {formatPrice(tp.totalSpent)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl border border-neutral-200 space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                  Monthly Purchase Summary
                </h4>
                {selectedEntry.analytics.monthlySummary.length === 0 ? (
                  <p className="text-xs text-neutral-500">No monthly orders yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {selectedEntry.analytics.monthlySummary.map((m) => (
                      <div
                        key={m.month}
                        className="flex items-center justify-between py-1 border-b border-neutral-100 last:border-b-0"
                      >
                        <span className="font-mono">{m.month}</span>
                        <span>
                          {m.orders} order(s) · {formatPrice(m.spent)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* C. Customer Order History */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Customer Order History ({selectedEntry.orders.length})
              </h4>
              {selectedEntry.orders.length === 0 ? (
                <p className="text-xs text-neutral-500">No orders placed.</p>
              ) : (
                <div className="border border-neutral-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-50 border-b text-[10px] uppercase text-neutral-500">
                      <tr>
                        <th className="px-3 py-2">Order</th>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Products</th>
                        <th className="px-3 py-2">Total</th>
                        <th className="px-3 py-2">Payment</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {selectedEntry.orders.map((o) => (
                        <tr key={o.id}>
                          <td className="px-3 py-2 font-medium">{o.orderNumber}</td>
                          <td className="px-3 py-2">
                            {new Date(o.createdAt).toLocaleDateString("en-IN")}
                          </td>
                          <td className="px-3 py-2">
                            {o.items.map((i) => `${i.name} ×${i.quantity}`).join(", ")}
                          </td>
                          <td className="px-3 py-2">{formatPrice(o.total)}</td>
                          <td className="px-3 py-2 uppercase">{o.paymentStatus}</td>
                          <td className="px-3 py-2 uppercase">{o.status.replace(/_/g, " ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* D. Customer Timeline */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#A98B5E]" />
                Customer Timeline
              </h4>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {selectedEntry.analytics.timeline.map((ev, idx) => (
                  <div
                    key={ev.date + idx}
                    className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs flex justify-between gap-3"
                  >
                    <div>
                      <p className="font-medium text-neutral-900">{ev.title}</p>
                      <p className="text-neutral-500">{ev.detail}</p>
                    </div>
                    <span className="text-[10px] text-neutral-400 shrink-0">
                      {new Date(ev.date).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Block Confirmation Dialog */}
      {blockTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setBlockTarget(null)}
          />
          <div className="relative w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="font-semibold text-base text-neutral-900">
              Block Customer — {blockTarget.displayName}?
            </h3>
            <p className="text-xs text-neutral-600">
              Blocking prevents new logins, orders, reviews, and profile edits while preserving historical orders.
            </p>
            <input
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="Reason for blocking (e.g. Repeated fake COD orders)"
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlockTarget(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBlock}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-medium cursor-pointer"
              >
                Confirm Block
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Dialog */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="font-semibold text-base text-red-700">
              Permanently Delete Customer?
            </h3>
            <p className="text-xs text-neutral-600">
              Customer: <strong>{deleteTarget.displayName}</strong> (
              {deleteTarget.phone || deleteTarget.email}). This action cannot be undone. Personal details and auth access will be permanently deleted while historical order/payment records are anonymized for accounting.
            </p>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder='Type "DELETE" to confirm'
              className="w-full px-3 py-2 border border-red-300 rounded-lg text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirmText("");
                }}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText.trim().toUpperCase() !== "DELETE"}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
