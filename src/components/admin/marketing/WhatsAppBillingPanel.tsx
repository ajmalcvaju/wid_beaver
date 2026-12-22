"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  RefreshCw,
  PlusCircle,
  SlidersHorizontal,
  AlertTriangle,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Loader2,
  Receipt,
  MessageSquare,
  IndianRupee,
  Calendar,
} from "lucide-react";
import { auth } from "@/lib/firebase/client";

interface BillingSummaryCategory {
  volume: number;
  baseCostInr: number;
  totalWithGstInr: number;
}

interface DailyBillingRow {
  date: string;
  startTs: number;
  category: string;
  pricingType: string;
  volume: number;
  baseCostInr: number;
  totalWithGstInr: number;
}

interface WalletTransactionRow {
  id: string;
  type: "topup" | "sync" | "adjustment";
  amountInr: number;
  note?: string;
  referenceId?: string | null;
  createdBy?: string;
  createdAt: string;
}

interface MessageBillingEventRow {
  id: string;
  wamid: string;
  status: string;
  recipientPhone?: string;
  billable?: boolean;
  category?: string;
  pricingType?: string;
  baseCostInr?: number;
  gstInr?: number;
  totalCostInr?: number;
  errorCode?: number | null;
  errorMessage?: string;
  updatedAt: string;
}

interface WhatsAppBillingResponse {
  waba: {
    id: string;
    name: string;
    currency: string;
    accountReviewStatus: string;
  } | null;
  metaApiError: string | null;
  wallet: {
    openingBalanceInr: number;
    syncedAt: string | null;
    topUpsSinceSyncInr: number;
    metaSpendSinceSyncBaseInr: number;
    metaSpendSinceSyncWithGstInr: number;
    includeGstInDeduction: boolean;
    estimatedBalanceInr: number;
    lowBalanceThresholdInr: number;
    isLowBalance: boolean;
    lastBillingError: {
      code: number;
      title: string;
      message: string;
      at: string;
    } | null;
  };
  summary: {
    days: number;
    totalBaseCostInr: number;
    totalGstInr: number;
    totalWithGstInr: number;
    totalBillableMessages: number;
    totalFreeMessages: number;
    byCategory: Record<string, BillingSummaryCategory>;
  };
  dailyBreakdown: DailyBillingRow[];
  walletTransactions: WalletTransactionRow[];
  messageEvents: MessageBillingEventRow[];
}

interface WhatsAppBillingPanelProps {
  onNotify: (msg: string) => void;
}

function formatInr(amount: number, decimals = 2): string {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function WhatsAppBillingPanel({ onNotify }: WhatsAppBillingPanelProps) {
  const [days, setDays] = useState<7 | 30 | 90 | 365>(30);
  const [data, setData] = useState<WhatsAppBillingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeSubTab, setActiveSubTab] = useState<"daily" | "wallet" | "messages">("daily");

  // Modals / forms
  const [showTopUpForm, setShowTopUpForm] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState("500");
  const [topUpRef, setTopUpRef] = useState("");
  const [topUpNote, setTopUpNote] = useState("UPI / Card Recharge in Meta Billing Hub");

  const [showSyncForm, setShowSyncForm] = useState(false);
  const [syncBalance, setSyncBalance] = useState("");
  const [syncThreshold, setSyncThreshold] = useState("100");
  const [syncIncludeGst, setSyncIncludeGst] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const loadBilling = useCallback(
    async (rangeDays: number) => {
      setLoading(true);
      setError("");
      try {
        const token = await auth?.currentUser?.getIdToken();
        if (!token) {
          setError("Please sign in as an admin to view WhatsApp billing.");
          setLoading(false);
          return;
        }
        const res = await fetch(`/api/whatsapp/billing?days=${rangeDays}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || `Failed to load billing (${res.status})`);
        }
        const parsed = json as WhatsAppBillingResponse;
        setData(parsed);
        setSyncBalance(String(parsed.wallet.estimatedBalanceInr || 0));
        setSyncThreshold(String(parsed.wallet.lowBalanceThresholdInr ?? 100));
        setSyncIncludeGst(parsed.wallet.includeGstInDeduction !== false);
      } catch (err) {
        setError((err as Error).message || "Unable to fetch WhatsApp billing.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadBilling(days);
  }, [days, loadBilling]);

  const callBillingPost = async (payload: Record<string, unknown>, successMsg: string) => {
    setSubmitting(true);
    try {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) throw new Error("Admin session expired. Please sign in again.");
      const res = await fetch("/api/whatsapp/billing", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update wallet.");
      onNotify(successMsg);
      await loadBilling(days);
      return true;
    } catch (err) {
      onNotify((err as Error).message || "Action failed.");
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await callBillingPost(
      {
        action: "topup",
        amountInr: Number(topUpAmount),
        referenceId: topUpRef,
        note: topUpNote,
      },
      `Logged ₹${topUpAmount} WhatsApp wallet top-up.`
    );
    if (ok) {
      setShowTopUpForm(false);
      setTopUpRef("");
    }
  };

  const handleSyncBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await callBillingPost(
      {
        action: "sync_balance",
        balanceInr: Number(syncBalance),
        lowBalanceThresholdInr: Number(syncThreshold),
        includeGstInDeduction: syncIncludeGst,
      },
      `Synced WhatsApp wallet balance to ₹${syncBalance}.`
    );
    if (ok) {
      setShowSyncForm(false);
    }
  };

  const handleClearError = async () => {
    await callBillingPost({ action: "clear_error" }, "Cleared billing alert.");
  };

  const wallet = data?.wallet;
  const summary = data?.summary;
  const waba = data?.waba;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#A98B5E]" />
            <h2 className="text-lg font-semibold text-[#211A16]">
              WhatsApp Cloud API Billing &amp; Wallet
            </h2>
          </div>
          <p className="text-xs text-neutral-500 mt-1">
            Live spend from Meta <code className="text-[11px] bg-neutral-100 px-1 rounded">pricing_analytics</code>, webhook message billing logs, and prepaid wallet tracker.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-neutral-100 rounded-lg p-1 text-xs">
            {([7, 30, 90, 365] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  days === d
                    ? "bg-[#211A16] text-white"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {d === 365 ? "1Y" : `${d}D`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadBilling(days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <a
            href="https://business.facebook.com/billing_hub/accounts"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#211A16] text-white hover:bg-neutral-800"
          >
            Meta Billing Hub
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Error / Low Balance Alerts */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data?.metaApiError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <p className="font-semibold">Meta Graph API Notice</p>
            <p className="mt-0.5">{data.metaApiError}</p>
          </div>
        </div>
      )}

      {wallet?.lastBillingError && (
        <div className="bg-red-50 border border-red-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-red-800">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            <div className="text-xs">
              <p className="font-semibold text-sm">
                Meta Billing Error #{wallet.lastBillingError.code}: {wallet.lastBillingError.title}
              </p>
              <p className="mt-0.5">{wallet.lastBillingError.message}</p>
              <p className="mt-1 text-red-600">
                Detected at {formatDateTime(wallet.lastBillingError.at)} — Recharge in Meta Billing Hub and log your top-up below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClearError}
            className="text-xs px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-700 hover:bg-red-100 shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {wallet?.isLowBalance && !wallet.lastBillingError && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Low Estimated Wallet Balance:</strong>{" "}
              {formatInr(wallet.estimatedBalanceInr)} is at or below your{" "}
              {formatInr(wallet.lowBalanceThresholdInr)} threshold.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowTopUpForm(true)}
            className="px-3 py-1 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 shrink-0 cursor-pointer"
          >
            Log Top-Up
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !data ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-12 text-center text-neutral-500 flex flex-col items-center gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#A98B5E]" />
          <span className="text-xs">Fetching live billing analytics from Meta Graph API...</span>
        </div>
      ) : (
        <>
          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Estimated Wallet Balance */}
            <div className="bg-white border border-neutral-200 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-neutral-500">
                  <span>Estimated Wallet Balance</span>
                  <Wallet className="w-4 h-4 text-[#A98B5E]" />
                </div>
                <p
                  className={`mt-2 text-2xl font-bold ${
                    wallet?.isLowBalance ? "text-red-600" : "text-[#211A16]"
                  }`}
                >
                  {wallet?.syncedAt
                    ? formatInr(wallet.estimatedBalanceInr)
                    : "Not Synced"}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  {wallet?.syncedAt
                    ? `Synced ${formatDateTime(wallet.syncedAt)}`
                    : "Sync once with Meta Billing Hub balance"}
                </p>
              </div>
              <div className="mt-3 pt-3 border-t border-neutral-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowTopUpForm((v) => !v);
                    setShowSyncForm(false);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#211A16] text-white text-[11px] font-medium hover:bg-neutral-800 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Top-Up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSyncForm((v) => !v);
                    setShowTopUpForm(false);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 text-neutral-700 text-[11px] font-medium hover:bg-neutral-50 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Sync
                </button>
              </div>
            </div>

            {/* Total Meta Spend (Period) */}
            <div className="bg-white border border-neutral-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Meta Spend (Last {days}D)</span>
                <IndianRupee className="w-4 h-4 text-[#A98B5E]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#211A16]">
                {formatInr(summary?.totalWithGstInr || 0, 2)}
              </p>
              <div className="mt-2 space-y-0.5 text-[11px] text-neutral-500">
                <p>Base Meta Cost: {formatInr(summary?.totalBaseCostInr || 0, 4)}</p>
                <p>Est. 18% GST: {formatInr(summary?.totalGstInr || 0, 4)}</p>
              </div>
            </div>

            {/* Billable Messages */}
            <div className="bg-white border border-neutral-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>Messages Billed ({days}D)</span>
                <MessageSquare className="w-4 h-4 text-[#A98B5E]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#211A16]">
                {(summary?.totalBillableMessages || 0).toLocaleString("en-IN")}
              </p>
              <div className="mt-2 space-y-0.5 text-[11px] text-neutral-500">
                <p>Free / Service: {(summary?.totalFreeMessages || 0).toLocaleString("en-IN")}</p>
                <p>
                  Avg cost/msg:{" "}
                  {summary && summary.totalBillableMessages > 0
                    ? formatInr(summary.totalBaseCostInr / summary.totalBillableMessages, 4)
                    : "₹0.00"}
                </p>
              </div>
            </div>

            {/* WABA Account Status */}
            <div className="bg-white border border-neutral-200 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span>WABA Account</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-lg font-bold text-[#211A16] truncate">
                {waba?.name || "WildBeaver"}
              </p>
              <div className="mt-2 space-y-0.5 text-[11px] text-neutral-500">
                <p>
                  Status:{" "}
                  <span className="font-semibold text-emerald-700">
                    {waba?.accountReviewStatus || "CONNECTED"}
                  </span>
                </p>
                <p>
                  Currency: <strong>{waba?.currency || "INR"}</strong> · ID:{" "}
                  <span className="font-mono text-[10px]">{waba?.id || "—"}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Inline Top-Up Form */}
          {showTopUpForm && (
            <form
              onSubmit={handleAddTopUp}
              className="bg-[#FAF8F5] border border-[#E5DDD3] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#211A16]">
                  Log Meta Wallet Top-Up (Recharge)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowTopUpForm(false)}
                  className="text-xs text-neutral-500 hover:text-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                    Amount Added (INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={topUpAmount}
                    onChange={(e) => setTopUpAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                    placeholder="500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                    UPI / Transaction Reference (Optional)
                  </label>
                  <input
                    type="text"
                    value={topUpRef}
                    onChange={(e) => setTopUpRef(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                    placeholder="e.g. UTR / Meta Receipt ID"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                    Note
                  </label>
                  <input
                    type="text"
                    value={topUpNote}
                    onChange={(e) => setTopUpNote(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Save Top-Up"}
              </button>
            </form>
          )}

          {/* Inline Sync Balance Form */}
          {showSyncForm && (
            <form
              onSubmit={handleSyncBalance}
              className="bg-[#FAF8F5] border border-[#E5DDD3] rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[#211A16]">
                    Sync Current Wallet Balance from Meta Billing Hub
                  </h3>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Enter the exact Available Funds shown in Meta Billing Hub. Future Meta spend will be auto-deducted from this point forward.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSyncForm(false)}
                  className="text-xs text-neutral-500 hover:text-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                    Current Meta Wallet Balance (INR) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={syncBalance}
                    onChange={(e) => setSyncBalance(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                    placeholder="e.g. 500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                    Low-Balance Alert Threshold (INR)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={syncThreshold}
                    onChange={(e) => setSyncThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg bg-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-neutral-700 pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncIncludeGst}
                    onChange={(e) => setSyncIncludeGst(e.target.checked)}
                    className="rounded border-neutral-300"
                  />
                  Include 18% GST in wallet deductions
                </label>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Syncing..." : "Save & Sync Balance"}
              </button>
            </form>
          )}

          {/* Category Breakdown */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { key: "MARKETING", label: "Marketing (Promos)", rate: "₹0.8631 / msg" },
              { key: "UTILITY", label: "Utility (Order Updates)", rate: "₹0.1150 / msg" },
              { key: "AUTHENTICATION", label: "Authentication (OTPs)", rate: "₹0.1150 / msg" },
              { key: "SERVICE", label: "Service (24h Replies)", rate: "Free" },
            ].map((cat) => {
              const stats = summary?.byCategory?.[cat.key] || {
                volume: 0,
                baseCostInr: 0,
                totalWithGstInr: 0,
              };
              return (
                <div
                  key={cat.key}
                  className="bg-white border border-neutral-200 rounded-xl p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-neutral-700">{cat.label}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                      {cat.rate}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-base font-bold text-[#211A16]">
                      {formatInr(stats.baseCostInr, 2)}
                    </span>
                    <span className="text-xs text-neutral-500">
                      {stats.volume.toLocaleString("en-IN")} msgs
                    </span>
                  </div>
                  <p className="text-[10px] text-neutral-400 mt-0.5">
                    Incl. 18% GST: {formatInr(stats.totalWithGstInr, 2)}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Sub-Tabs for Ledger / Billing Tables */}
          <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="border-b border-neutral-200 px-4 pt-3 flex flex-wrap gap-2">
              {[
                {
                  id: "daily" as const,
                  label: `Daily Meta Billing (${data?.dailyBreakdown.length || 0})`,
                  icon: Calendar,
                },
                {
                  id: "wallet" as const,
                  label: `Wallet Transactions (${data?.walletTransactions.length || 0})`,
                  icon: Receipt,
                },
                {
                  id: "messages" as const,
                  label: `Per-Message Webhook Logs (${data?.messageEvents.length || 0})`,
                  icon: MessageSquare,
                },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveSubTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
                      activeSubTab === t.id
                        ? "border-[#211A16] text-[#211A16]"
                        : "border-transparent text-neutral-500 hover:text-neutral-800"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* 1. Daily Meta Billing Table */}
            {activeSubTab === "daily" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 text-neutral-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Billing Type</th>
                      <th className="px-4 py-3 text-right">Volume</th>
                      <th className="px-4 py-3 text-right">Meta Base Cost</th>
                      <th className="px-4 py-3 text-right">Total (+18% GST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {!data || data.dailyBreakdown.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                          No Meta billing records found for the last {days} days.
                        </td>
                      </tr>
                    ) : (
                      data.dailyBreakdown.map((row, idx) => (
                        <tr key={`${row.date}-${row.category}-${idx}`} className="hover:bg-neutral-50">
                          <td className="px-4 py-2.5 font-medium text-[#211A16]">{row.date}</td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-neutral-100 text-neutral-700">
                              {row.category}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-neutral-500">{row.pricingType}</td>
                          <td className="px-4 py-2.5 text-right font-medium">
                            {row.volume.toLocaleString("en-IN")}
                          </td>
                          <td className="px-4 py-2.5 text-right">{formatInr(row.baseCostInr, 4)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#211A16]">
                            {formatInr(row.totalWithGstInr, 4)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* 2. Wallet Transactions Table */}
            {activeSubTab === "wallet" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 text-neutral-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Date &amp; Time</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Note</th>
                      <th className="px-4 py-3">Logged By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {!data || data.walletTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                          No wallet top-ups or balance syncs logged yet. Click &ldquo;Sync&rdquo; or &ldquo;Top-Up&rdquo; above to start tracking.
                        </td>
                      </tr>
                    ) : (
                      data.walletTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-neutral-50">
                          <td className="px-4 py-2.5 text-neutral-600">
                            {formatDateTime(tx.createdAt)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                tx.type === "topup"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {tx.type === "topup" ? "TOP-UP" : "BALANCE SYNC"}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-[#211A16]">
                            {tx.type === "topup" ? "+" : ""}
                            {formatInr(tx.amountInr, 2)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-neutral-500">
                            {tx.referenceId || "—"}
                          </td>
                          <td className="px-4 py-2.5 text-neutral-600">{tx.note || "—"}</td>
                          <td className="px-4 py-2.5 text-neutral-500">{tx.createdBy || "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* 3. Per-Message Webhook Billing Logs */}
            {activeSubTab === "messages" && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 text-neutral-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Updated</th>
                      <th className="px-4 py-3">Recipient</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Billable</th>
                      <th className="px-4 py-3 text-right">Est. Cost (+GST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {!data || data.messageEvents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                          No webhook billing events captured yet. New WhatsApp messages sent from now on will automatically log here via{" "}
                          <code className="bg-neutral-100 px-1 rounded">/api/whatsapp/webhook</code>.
                        </td>
                      </tr>
                    ) : (
                      data.messageEvents.map((ev) => (
                        <tr key={ev.id} className="hover:bg-neutral-50">
                          <td className="px-4 py-2.5 text-neutral-600">
                            {formatDateTime(ev.updatedAt)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-[#211A16]">
                            {ev.recipientPhone ? `+${ev.recipientPhone}` : "—"}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                ev.status === "failed"
                                  ? "bg-red-100 text-red-700"
                                  : ev.status === "read" || ev.status === "delivered"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-neutral-100 text-neutral-700"
                              }`}
                            >
                              {ev.status}
                            </span>
                            {ev.errorCode && (
                              <span className="ml-1.5 text-[10px] text-red-600">
                                (#{ev.errorCode})
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-neutral-600">
                            {ev.category || "—"}
                          </td>
                          <td className="px-4 py-2.5">
                            {ev.billable === true
                              ? "Yes"
                              : ev.billable === false
                              ? "Free"
                              : "Pending"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium text-[#211A16]">
                            {typeof ev.totalCostInr === "number"
                              ? formatInr(ev.totalCostInr, 4)
                              : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
