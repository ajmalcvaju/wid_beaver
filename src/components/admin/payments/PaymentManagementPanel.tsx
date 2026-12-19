"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  Eye,
  X,
  CreditCard,
  RefreshCw,
  RotateCcw,
  Landmark,
  AlertCircle,
  CheckCircle2,
  XCircle,
  FlaskConical,
  ShieldCheck,
  Loader2,
  Zap,
} from "lucide-react";
import type { PaymentRecord, PaymentStatus } from "@/types/ecommerce";
import { adminUpdatePaymentStatusClient } from "@/lib/firebase/payments";
import { auth } from "@/lib/firebase/client";
import { formatPrice } from "@/lib/format";
import type {
  RazorpayMode,
  RazorpayOnDemandSettlementItem,
  RazorpayPaymentItem,
  RazorpayRefundItem,
  RazorpaySettlementItem,
} from "@/lib/server/razorpay";

interface PaymentManagementPanelProps {
  payments: PaymentRecord[];
  adminUid: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type PaymentSubTab = "razorpay" | "refunds" | "settlements" | "ledger";

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  "pending",
  "processing",
  "successful",
  "failed",
  "partially_paid",
  "partially_refunded",
  "refunded",
];

function formatUnixDate(unixSec?: number): string {
  if (!unixSec) return "—";
  return new Date(unixSec * 1000).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function rzpStatusBadge(status: string): string {
  const s = (status || "").toLowerCase();
  if (s === "captured" || s === "processed") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (s === "refunded") {
    return "bg-purple-50 text-purple-700 border-purple-200";
  }
  if (s === "authorized" || s === "created" || s === "pending") {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (s === "failed") {
    return "bg-red-50 text-red-700 border-red-200";
  }
  return "bg-neutral-100 text-neutral-700 border-neutral-200";
}

export function PaymentManagementPanel({
  payments,
  adminUid,
  onRefresh,
  onNotify,
}: PaymentManagementPanelProps) {
  const [subTab, setSubTab] = useState<PaymentSubTab>("razorpay");

  // Live Razorpay API state
  const [rzpMode, setRzpMode] = useState<RazorpayMode>("test");
  const [rzpKeyMasked, setRzpKeyMasked] = useState("");
  const [rzpPayments, setRzpPayments] = useState<RazorpayPaymentItem[]>([]);
  const [rzpRefunds, setRzpRefunds] = useState<RazorpayRefundItem[]>([]);
  const [rzpSettlements, setRzpSettlements] = useState<RazorpaySettlementItem[]>([]);
  const [rzpOnDemand, setRzpOnDemand] = useState<RazorpayOnDemandSettlementItem[]>([]);
  const [rzpLoading, setRzpLoading] = useState(false);

  // Instant Settlement ("Settle Now") Modal
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [settleMode, setSettleMode] = useState<"full" | "partial">("full");
  const [settleAmount, setSettleAmount] = useState("");
  const [settleDesc, setSettleDesc] = useState("WildBeaver instant bank payout");
  const [settlingNow, setSettlingNow] = useState(false);
  const [settleError, setSettleError] = useState("");
  const [rzpError, setRzpError] = useState("");
  const [rzpSearch, setRzpSearch] = useState("");
  const [rzpStatusFilter, setRzpStatusFilter] = useState<string>("ALL");

  // 1-Click Razorpay Refund Modal
  const [refundTarget, setRefundTarget] = useState<RazorpayPaymentItem | null>(null);
  const [refundType, setRefundType] = useState<"full" | "partial">("full");
  const [refundPartialAmount, setRefundPartialAmount] = useState("");
  const [refundSpeed, setRefundSpeed] = useState<"normal" | "optimum">("normal");
  const [refundReason, setRefundReason] = useState("Customer requested refund");
  const [issuingRefund, setIssuingRefund] = useState(false);

  // Store Ledger (Firestore) state
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "ALL">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<PaymentStatus>("successful");
  const [editAmountPaid, setEditAmountPaid] = useState("0");
  const [editRefund, setEditRefund] = useState("0");
  const [remarks, setRemarks] = useState("");

  const syncRazorpay = useCallback(async () => {
    setRzpLoading(true);
    setRzpError("");
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        throw new Error("Admin session token missing. Please re-sign in.");
      }
      const res = await fetch("/api/payments/razorpay/admin/", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        mode?: RazorpayMode;
        keyIdMasked?: string;
        payments?: RazorpayPaymentItem[];
        refunds?: RazorpayRefundItem[];
        settlements?: RazorpaySettlementItem[];
        onDemandSettlements?: RazorpayOnDemandSettlementItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load Razorpay data.");
      }
      setRzpMode(data.mode || "unconfigured");
      setRzpKeyMasked(data.keyIdMasked || "");
      setRzpPayments(data.payments || []);
      setRzpRefunds(data.refunds || []);
      setRzpSettlements(data.settlements || []);
      setRzpOnDemand(data.onDemandSettlements || []);
      if (data.error) setRzpError(data.error);
    } catch (err) {
      setRzpError(
        err instanceof Error ? err.message : "Unable to connect to Razorpay."
      );
    } finally {
      setRzpLoading(false);
    }
  }, []);

  useEffect(() => {
    void syncRazorpay();
  }, [syncRazorpay]);

  // Razorpay KPI summary
  const rzpSummary = useMemo(() => {
    const captured = rzpPayments.filter(
      (p) => p.status === "captured" || p.status === "refunded"
    );
    const capturedTotalInr = captured.reduce((s, p) => s + p.amount / 100, 0);
    const refundedTotalInr = rzpRefunds.reduce((s, r) => s + r.amount / 100, 0);
    const settledTotalInr = rzpSettlements
      .filter((st) => st.status === "processed")
      .reduce((s, st) => s + st.amount / 100, 0);
    const failedCount = rzpPayments.filter((p) => p.status === "failed").length;
    return {
      capturedCount: captured.length,
      capturedTotalInr,
      refundsCount: rzpRefunds.length,
      refundedTotalInr,
      settlementsCount: rzpSettlements.length,
      settledTotalInr,
      failedCount,
    };
  }, [rzpPayments, rzpRefunds, rzpSettlements]);

  const filteredRzpPayments = useMemo(() => {
    let list = [...rzpPayments];
    if (rzpSearch.trim()) {
      const q = rzpSearch.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.id.toLowerCase().includes(q) ||
          (p.order_id || "").toLowerCase().includes(q) ||
          (p.email || "").toLowerCase().includes(q) ||
          (p.contact || "").toLowerCase().includes(q) ||
          (p.method || "").toLowerCase().includes(q)
      );
    }
    if (rzpStatusFilter !== "ALL") {
      list = list.filter((p) => p.status === rzpStatusFilter);
    }
    return list;
  }, [rzpPayments, rzpSearch, rzpStatusFilter]);

  function openRefundModal(p: RazorpayPaymentItem) {
    const remainingInr = Math.max(0, (p.amount - (p.amount_refunded || 0)) / 100);
    setRefundTarget(p);
    setRefundType("full");
    setRefundPartialAmount(String(remainingInr));
    setRefundSpeed("normal");
    setRefundReason("Customer requested refund");
  }

  async function handleIssueRazorpayRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    const remainingInr = Math.max(
      0,
      (refundTarget.amount - (refundTarget.amount_refunded || 0)) / 100
    );
    const requestedInr =
      refundType === "full" ? undefined : Number(refundPartialAmount);

    if (
      refundType === "partial" &&
      (!requestedInr || requestedInr <= 0 || requestedInr > remainingInr)
    ) {
      onNotify(`Enter a valid refund amount between ₹1 and ${formatPrice(remainingInr)}`);
      return;
    }

    setIssuingRefund(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error("Admin session missing.");

      const res = await fetch("/api/payments/razorpay/refund/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          paymentId: refundTarget.id,
          amountInr: requestedInr,
          fullAmountInr: refundTarget.amount / 100,
          speed: refundSpeed,
          reason: refundReason.trim() || "Admin panel refund",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        refund?: RazorpayRefundItem;
        refundedInr?: number;
      };
      if (!res.ok) {
        throw new Error(data.error || "Refund failed.");
      }

      onNotify(
        `Refund ${data.refund?.id || ""} issued for ${formatPrice(
          data.refundedInr || remainingInr
        )} (${rzpMode.toUpperCase()} mode)`
      );
      setRefundTarget(null);
      await Promise.all([syncRazorpay(), onRefresh()]);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Unable to issue refund.");
    } finally {
      setIssuingRefund(false);
    }
  }

  async function handleInstantSettle(e: React.FormEvent) {
    e.preventDefault();
    setSettleError("");
    const customInr = settleMode === "partial" ? Number(settleAmount) : undefined;
    if (settleMode === "partial" && (!customInr || customInr <= 0)) {
      setSettleError("Enter a valid settlement amount in ₹.");
      return;
    }

    setSettlingNow(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error("Admin session missing.");

      const res = await fetch("/api/payments/razorpay/settle/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          settleFullBalance: settleMode === "full",
          amountInr: customInr,
          description: settleDesc.trim() || "WildBeaver instant bank payout",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        settlement?: RazorpayOnDemandSettlementItem;
      };
      if (!res.ok) {
        throw new Error(data.error || "Instant settlement failed.");
      }

      onNotify(
        `Instant settlement initiated (${data.settlement?.id || "processed"})!`
      );
      setSettleModalOpen(false);
      await syncRazorpay();
    } catch (err) {
      setSettleError(
        err instanceof Error ? err.message : "Unable to initiate instant settlement."
      );
    } finally {
      setSettlingNow(false);
    }
  }

  // Firestore store ledger filtering
  const filteredLedger = useMemo(() => {
    let list = [...payments];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.transactionId.toLowerCase().includes(q) ||
          p.orderNumber.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q)
      );
    }
    if (statusFilter !== "ALL") {
      list = list.filter((p) => p.paymentStatus === statusFilter);
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [payments, search, statusFilter]);

  const selected = payments.find((p) => p.id === selectedId) || null;

  function openModal(p: PaymentRecord) {
    setSelectedId(p.id);
    setEditStatus(p.paymentStatus);
    setEditAmountPaid(String(p.amountPaid));
    setEditRefund(String(p.refundAmount));
    setRemarks(p.notes || "");
  }

  async function handleSavePayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    await adminUpdatePaymentStatusClient({
      paymentId: selected.id,
      paymentStatus: editStatus,
      amountPaid: Number(editAmountPaid) || 0,
      refundAmount: Number(editRefund) || 0,
      remarks: remarks.trim() || "Manual admin payment update",
      adminUid,
    });
    await onRefresh();
    setSelectedId(null);
    onNotify(`Payment ${selected.transactionId} updated (${editStatus})`);
  }

  return (
    <div className="space-y-5">
      {/* Razorpay Connection & Mode Banner */}
      <div
        className={`rounded-xl border px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${
          rzpMode === "live"
            ? "bg-emerald-50/70 border-emerald-200"
            : rzpMode === "test"
            ? "bg-amber-50/80 border-amber-200"
            : "bg-red-50/80 border-red-200"
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 p-2 rounded-lg ${
              rzpMode === "live"
                ? "bg-emerald-100 text-emerald-700"
                : rzpMode === "test"
                ? "bg-amber-100 text-amber-800"
                : "bg-red-100 text-red-700"
            }`}
          >
            {rzpMode === "live" ? (
              <ShieldCheck className="w-4 h-4" />
            ) : rzpMode === "test" ? (
              <FlaskConical className="w-4 h-4" />
            ) : (
              <AlertCircle className="w-4 h-4" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[#211A16]">
                Razorpay Payment Hub
              </h3>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  rzpMode === "live"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : rzpMode === "test"
                    ? "bg-amber-600 text-white border-amber-600"
                    : "bg-red-600 text-white border-red-600"
                }`}
              >
                {rzpMode === "live"
                  ? "LIVE MODE"
                  : rzpMode === "test"
                  ? "TEST MODE"
                  : "NOT CONFIGURED"}
              </span>
              {rzpKeyMasked && (
                <span className="text-[11px] font-mono text-neutral-600">
                  {rzpKeyMasked}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 mt-0.5">
              {rzpMode === "live"
                ? "Connected to live Razorpay account. Refunds issued here transfer real funds back to customers."
                : rzpMode === "test"
                ? "Using Razorpay Test Keys — you can test payments and 1-click refunds safely. Swap to Live keys in Vercel when ready to go live."
                : "Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local and Vercel to enable live Razorpay management."}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void syncRazorpay()}
          disabled={rzpLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${rzpLoading ? "animate-spin" : ""}`} />
          {rzpLoading ? "Syncing..." : "Sync Razorpay"}
        </button>
      </div>

      {rzpError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {rzpError}
        </div>
      )}

      {/* Razorpay KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span className="uppercase tracking-wider text-[10px]">Captured (Razorpay)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {formatPrice(Math.round(rzpSummary.capturedTotalInr))}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            {rzpSummary.capturedCount} successful payment{rzpSummary.capturedCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span className="uppercase tracking-wider text-[10px]">Refunded</span>
            <RotateCcw className="w-4 h-4 text-purple-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {formatPrice(Math.round(rzpSummary.refundedTotalInr))}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            {rzpSummary.refundsCount} refund{rzpSummary.refundsCount === 1 ? "" : "s"} issued
          </p>
        </div>

        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span className="uppercase tracking-wider text-[10px]">Bank Settlements</span>
            <Landmark className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {formatPrice(Math.round(rzpSummary.settledTotalInr))}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            {rzpSummary.settlementsCount} payout{rzpSummary.settlementsCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-neutral-200 p-4">
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span className="uppercase tracking-wider text-[10px]">Failed Attempts</span>
            <XCircle className="w-4 h-4 text-red-500" />
          </div>
          <p className="mt-1.5 text-xl font-semibold text-[#211A16]">
            {rzpSummary.failedCount}
          </p>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Last {rzpPayments.length} Razorpay transactions
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-200 pb-3">
        {(
          [
            {
              id: "razorpay",
              label: `Razorpay Transactions (${rzpPayments.length})`,
              icon: CreditCard,
            },
            {
              id: "refunds",
              label: `Refunds (${rzpRefunds.length})`,
              icon: RotateCcw,
            },
            {
              id: "settlements",
              label: `Settlements (${rzpSettlements.length})`,
              icon: Landmark,
            },
            {
              id: "ledger",
              label: `Store Ledger / COD (${payments.length})`,
              icon: Eye,
            },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                subTab === t.id
                  ? "bg-[#211A16] text-white"
                  : "bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: RAZORPAY LIVE PAYMENTS */}
      {subTab === "razorpay" && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-neutral-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={rzpSearch}
                onChange={(e) => setRzpSearch(e.target.value)}
                placeholder="Search by Payment ID (pay_...), Order ID, Email, Phone, or Method..."
                className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
              />
            </div>
            <select
              value={rzpStatusFilter}
              onChange={(e) => setRzpStatusFilter(e.target.value)}
              className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
            >
              <option value="ALL">All Razorpay Statuses</option>
              <option value="captured">CAPTURED</option>
              <option value="refunded">REFUNDED</option>
              <option value="authorized">AUTHORIZED</option>
              <option value="failed">FAILED</option>
            </select>
          </div>

          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            {rzpLoading && rzpPayments.length === 0 ? (
              <div className="py-14 text-center text-xs text-neutral-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading Razorpay transactions...
              </div>
            ) : filteredRzpPayments.length === 0 ? (
              <div className="py-14 text-center text-sm text-neutral-500">
                <CreditCard className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                No Razorpay transactions found in {rzpMode.toUpperCase()} mode yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-4 py-3">Payment ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Fee + Tax</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredRzpPayments.map((p) => {
                      const amountInr = p.amount / 100;
                      const refundedInr = (p.amount_refunded || 0) / 100;
                      const feeInr = ((p.fee || 0) + (p.tax || 0)) / 100;
                      const canRefund =
                        p.status === "captured" && p.amount_refunded < p.amount;
                      return (
                        <tr key={p.id} className="hover:bg-neutral-50">
                          <td className="px-4 py-3">
                            <p className="font-mono font-semibold text-[#211A16] text-[11px]">
                              {p.id}
                            </p>
                            {p.order_id && (
                              <p className="font-mono text-[10px] text-neutral-400">
                                {p.order_id}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-neutral-800">{p.contact || "—"}</p>
                            <p className="text-[10px] text-neutral-400">
                              {p.email || "—"}
                            </p>
                          </td>
                          <td className="px-4 py-3 uppercase font-medium text-neutral-700">
                            {p.method || "—"}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#211A16]">
                              {formatPrice(amountInr)}
                            </p>
                            {refundedInr > 0 && (
                              <p className="text-[10px] text-purple-700">
                                Refunded: {formatPrice(refundedInr)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-neutral-500">
                            {feeInr > 0 ? `₹${feeInr.toFixed(2)}` : "—"}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`uppercase font-semibold text-[10px] px-2.5 py-0.5 rounded-full border ${rzpStatusBadge(
                                p.status
                              )}`}
                            >
                              {p.refund_status === "partial"
                                ? "PARTIAL REFUND"
                                : p.status}
                            </span>
                            {p.error_description && (
                              <p className="text-[10px] text-red-600 mt-0.5 max-w-[180px] truncate">
                                {p.error_description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                            {formatUnixDate(p.created_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canRefund ? (
                              <button
                                type="button"
                                onClick={() => openRefundModal(p)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#211A16] text-white text-[11px] font-medium hover:bg-neutral-800 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Refund
                              </button>
                            ) : (
                              <span className="text-[11px] text-neutral-400">
                                {p.status === "refunded" ? "Refunded" : "—"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RAZORPAY REFUNDS */}
      {subTab === "refunds" && (
        <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
          {rzpRefunds.length === 0 ? (
            <div className="py-14 text-center text-sm text-neutral-500">
              <RotateCcw className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
              No Razorpay refunds issued yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Refund ID</th>
                    <th className="px-4 py-3">Payment ID</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Speed</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Issued On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {rzpRefunds.map((r) => (
                    <tr key={r.id} className="hover:bg-neutral-50">
                      <td className="px-4 py-3 font-mono font-semibold text-[#211A16]">
                        {r.id}
                      </td>
                      <td className="px-4 py-3 font-mono text-neutral-600">
                        {r.payment_id}
                      </td>
                      <td className="px-4 py-3 font-semibold text-purple-700">
                        {formatPrice(r.amount / 100)}
                      </td>
                      <td className="px-4 py-3 capitalize text-neutral-600">
                        {r.speed_processed || r.speed_requested || "normal"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`uppercase font-semibold text-[10px] px-2.5 py-0.5 rounded-full border ${rzpStatusBadge(
                            r.status
                          )}`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-neutral-500">
                        {formatUnixDate(r.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RAZORPAY SETTLEMENTS */}
      {subTab === "settlements" && (
        <div className="space-y-4">
          {/* Instant Settlement ("Settle Now") Action Bar */}
          <div className="bg-white rounded-xl border border-neutral-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-[#211A16] flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-[#A98B5E]" />
                Instant On-Demand Settlement
              </h4>
              <p className="text-xs text-neutral-500 mt-0.5">
                Transfer your unsettled Razorpay balance immediately to your linked HDFC bank account (24×7 via IMPS).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSettleError("");
                setSettleMode("full");
                setSettleAmount("");
                setSettleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-[#A98B5E]" />
              Settle Now (Instant)
            </button>
          </div>

          {/* Instant / On-Demand Settlements History */}
          {rzpOnDemand.length > 0 && (
            <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
              <div className="px-4 py-3 bg-neutral-50 border-b text-xs font-semibold text-[#211A16]">
                Instant Settlements ({rzpOnDemand.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50/70 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-4 py-2.5">Instant ID</th>
                      <th className="px-4 py-2.5">Requested / Settled</th>
                      <th className="px-4 py-2.5">Fees & Tax</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rzpOnDemand.map((od) => (
                      <tr key={od.id} className="hover:bg-neutral-50">
                        <td className="px-4 py-3 font-mono font-semibold text-[#211A16]">
                          {od.id}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {formatPrice(
                            ((od.amount_settled ?? od.amount_requested ?? od.amount ?? 0) as number) /
                              100
                          )}
                        </td>
                        <td className="px-4 py-3 text-neutral-500">
                          ₹{(((od.fees || 0) + (od.tax || 0)) / 100).toFixed(2)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`uppercase font-semibold text-[10px] px-2.5 py-0.5 rounded-full border ${rzpStatusBadge(
                              od.status
                            )}`}
                          >
                            {od.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-neutral-500">
                          {formatUnixDate(od.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Normal Bank Settlements Table */}
          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            {rzpSettlements.length === 0 ? (
              <div className="py-14 px-6 text-center text-sm text-neutral-500">
                <Landmark className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                <p className="font-medium text-neutral-700">
                  No bank settlements recorded yet.
                </p>
                {rzpMode === "test" && (
                  <p className="text-xs text-neutral-400 mt-1 max-w-md mx-auto">
                    Razorpay does not create real bank payouts in Test Mode. Once you switch to Live Keys, every HDFC bank settlement and UTR number will appear here automatically.
                  </p>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-4 py-3">Settlement ID</th>
                      <th className="px-4 py-3">Amount Settled</th>
                      <th className="px-4 py-3">Fees & Tax</th>
                      <th className="px-4 py-3">Bank UTR</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rzpSettlements.map((st) => (
                      <tr key={st.id} className="hover:bg-neutral-50">
                        <td className="px-4 py-3 font-mono font-semibold text-[#211A16]">
                          {st.id}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {formatPrice(st.amount / 100)}
                        </td>
                        <td className="px-4 py-3 text-neutral-500">
                          ₹{((st.fees + st.tax) / 100).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 font-mono text-neutral-600">
                          {st.utr || "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`uppercase font-semibold text-[10px] px-2.5 py-0.5 rounded-full border ${rzpStatusBadge(
                              st.status
                            )}`}
                          >
                            {st.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-neutral-500">
                          {formatUnixDate(st.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: STORE FIRESTORE PAYMENT LEDGER / COD */}
      {subTab === "ledger" && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-neutral-200 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Transaction ID, Order ID, or Customer..."
                className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as PaymentStatus | "ALL")
              }
              className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
            >
              <option value="ALL">All Payment Statuses</option>
              {ALL_PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ").toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
            {filteredLedger.length === 0 ? (
              <div className="py-14 text-center text-sm text-neutral-500">
                <CreditCard className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                No store payment ledger records yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b text-[11px] uppercase text-neutral-500">
                    <tr>
                      <th className="px-4 py-3">Transaction ID</th>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Method / Gateway</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Paid / Refund</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredLedger.map((p) => (
                      <tr key={p.id} className="hover:bg-neutral-50">
                        <td className="px-4 py-3 font-mono text-[11px]">
                          {p.transactionId}
                        </td>
                        <td className="px-4 py-3 font-medium">{p.orderNumber}</td>
                        <td className="px-4 py-3">{p.customerName}</td>
                        <td className="px-4 py-3 uppercase">
                          {p.paymentMethod} · {p.paymentGateway}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {formatPrice(p.amount)}
                        </td>
                        <td className="px-4 py-3">
                          Paid: {formatPrice(p.amountPaid)}
                          {p.refundAmount > 0 && (
                            <span className="block text-red-600">
                              Refund: {formatPrice(p.refundAmount)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="uppercase font-semibold text-[10px] px-2.5 py-0.5 rounded-full bg-neutral-100 border">
                            {p.paymentStatus.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openModal(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-md hover:bg-neutral-100 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Instant Settlement ("Settle Now") Modal */}
      {settleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !settlingNow && setSettleModalOpen(false)}
          />
          <form
            onSubmit={handleInstantSettle}
            className="relative w-full max-w-[460px] bg-white rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-base text-[#211A16] flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-[#A98B5E]" />
                  Instant Bank Settlement
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Settle captured Razorpay funds to your HDFC bank account immediately.
                </p>
              </div>
              <button
                type="button"
                disabled={settlingNow}
                onClick={() => setSettleModalOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {settleError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{settleError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettleMode("full")}
                  className={`py-2.5 px-3 rounded-lg border font-medium cursor-pointer ${
                    settleMode === "full"
                      ? "bg-[#211A16] text-white border-[#211A16]"
                      : "bg-white text-neutral-700 border-neutral-300"
                  }`}
                >
                  Full Available Balance
                </button>
                <button
                  type="button"
                  onClick={() => setSettleMode("partial")}
                  className={`py-2.5 px-3 rounded-lg border font-medium cursor-pointer ${
                    settleMode === "partial"
                      ? "bg-[#211A16] text-white border-[#211A16]"
                      : "bg-white text-neutral-700 border-neutral-300"
                  }`}
                >
                  Custom Amount
                </button>
              </div>

              {settleMode === "partial" && (
                <div>
                  <label className="block text-neutral-600 mb-1">
                    Amount to Settle (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    required
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    placeholder="e.g. 2000"
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-neutral-600 mb-1">
                  Description (Optional)
                </label>
                <input
                  value={settleDesc}
                  onChange={(e) => setSettleDesc(e.target.value)}
                  placeholder="WildBeaver instant bank payout"
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>

              <p className="text-[11px] text-neutral-500">
                Note: Razorpay charges a small instant-settlement fee and requires Instant/On-Demand Settlements to be enabled on your Razorpay account.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={settlingNow}
                onClick={() => setSettleModalOpen(false)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={settlingNow}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#211A16] text-white rounded-lg text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {settlingNow ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Settling...
                  </>
                ) : (
                  "Settle Now"
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1-Click Razorpay Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !issuingRefund && setRefundTarget(null)}
          />
          <form
            onSubmit={handleIssueRazorpayRefund}
            className="relative w-full max-w-[480px] bg-white rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-base text-[#211A16]">
                  Issue Razorpay Refund
                </h3>
                <p className="text-xs text-neutral-500 font-mono mt-0.5">
                  {refundTarget.id} · Captured {formatPrice(refundTarget.amount / 100)}
                </p>
              </div>
              <button
                type="button"
                disabled={issuingRefund}
                onClick={() => setRefundTarget(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {rzpMode === "test" && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-800">
                Running in <strong>TEST MODE</strong> — this creates a simulated Razorpay refund so you can verify the full workflow safely.
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRefundType("full")}
                  className={`py-2.5 px-3 rounded-lg border font-medium cursor-pointer ${
                    refundType === "full"
                      ? "bg-[#211A16] text-white border-[#211A16]"
                      : "bg-white text-neutral-700 border-neutral-300"
                  }`}
                >
                  Full Refund (
                  {formatPrice(
                    (refundTarget.amount - (refundTarget.amount_refunded || 0)) / 100
                  )}
                  )
                </button>
                <button
                  type="button"
                  onClick={() => setRefundType("partial")}
                  className={`py-2.5 px-3 rounded-lg border font-medium cursor-pointer ${
                    refundType === "partial"
                      ? "bg-[#211A16] text-white border-[#211A16]"
                      : "bg-white text-neutral-700 border-neutral-300"
                  }`}
                >
                  Partial Refund
                </button>
              </div>

              {refundType === "partial" && (
                <div>
                  <label className="block text-neutral-600 mb-1">
                    Refund Amount (₹) — Max{" "}
                    {formatPrice(
                      (refundTarget.amount - (refundTarget.amount_refunded || 0)) /
                        100
                    )}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={
                      (refundTarget.amount - (refundTarget.amount_refunded || 0)) /
                      100
                    }
                    step="0.01"
                    required
                    value={refundPartialAmount}
                    onChange={(e) => setRefundPartialAmount(e.target.value)}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-neutral-600 mb-1">
                  Refund Speed
                </label>
                <select
                  value={refundSpeed}
                  onChange={(e) =>
                    setRefundSpeed(e.target.value as "normal" | "optimum")
                  }
                  className="w-full px-3 py-2 border rounded-lg"
                >
                  <option value="normal">Normal (5–7 business days · No extra fee)</option>
                  <option value="optimum">Optimum / Instant (If enabled on Razorpay)</option>
                </select>
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Reason (Saved in Razorpay & Audit Log) *
                </label>
                <input
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="e.g. Order cancelled before dispatch / Returned item"
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={issuingRefund}
                onClick={() => setRefundTarget(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={issuingRefund}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#211A16] text-white rounded-lg text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {issuingRefund ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  "Confirm Razorpay Refund"
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Store Ledger Payment Details & Manual Update Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSelectedId(null)}
          />
          <form
            onSubmit={handleSavePayment}
            className="relative w-full max-w-[520px] bg-white rounded-2xl p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-base">
                  Payment {selected.transactionId}
                </h3>
                <p className="text-xs text-neutral-500">
                  Order {selected.orderNumber} · {selected.customerName} ·{" "}
                  {selected.currency} {formatPrice(selected.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-600 mb-1">
                  Payment Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as PaymentStatus)
                  }
                  className="w-full px-3 py-2 border rounded-lg uppercase"
                >
                  {ALL_PAYMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-neutral-600 mb-1">
                  Amount Paid (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editAmountPaid}
                  onChange={(e) => setEditAmountPaid(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-neutral-600 mb-1">
                  Refund Amount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editRefund}
                  onChange={(e) => setEditRefund(e.target.value)}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-neutral-600 mb-1">
                  Gateway Ref
                </label>
                <input
                  disabled
                  value={selected.gatewayReference || "—"}
                  className="w-full px-3 py-2 border rounded-lg bg-neutral-50 text-neutral-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-neutral-600 mb-1">
                Admin Reason / Remarks (Recorded in Audit Log) *
              </label>
              <input
                required
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Verified COD cash collection / Processed UPI refund"
                className="w-full px-3 py-2 border rounded-lg text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-[#211A16] text-white rounded-lg text-xs uppercase tracking-wider cursor-pointer"
              >
                Save Payment Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
