"use client";

import React, { useMemo, useState } from "react";
import { Search, Eye, X, CreditCard } from "lucide-react";
import type { PaymentRecord, PaymentStatus } from "@/types/ecommerce";
import { adminUpdatePaymentStatusClient } from "@/lib/firebase/payments";
import { formatPrice } from "@/lib/format";

interface PaymentManagementPanelProps {
  payments: PaymentRecord[];
  adminUid: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  "pending",
  "processing",
  "successful",
  "failed",
  "partially_paid",
  "partially_refunded",
  "refunded",
];

export function PaymentManagementPanel({
  payments,
  adminUid,
  onRefresh,
  onNotify,
}: PaymentManagementPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | "ALL">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<PaymentStatus>("successful");
  const [editAmountPaid, setEditAmountPaid] = useState("0");
  const [editRefund, setEditRefund] = useState("0");
  const [remarks, setRemarks] = useState("");

  const filtered = useMemo(() => {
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
        {filtered.length === 0 ? (
          <div className="py-14 text-center text-sm text-neutral-500">
            <CreditCard className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
            No payment transactions recorded yet.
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
                {filtered.map((p) => (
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

      {/* Payment Details & Manual Update Modal */}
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
