"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, CheckCircle2, XCircle, PackageCheck } from "lucide-react";
import type { ReturnExchangeRequest, ReturnExchangeStatus } from "@/types/ecommerce";
import {
  adminProcessReturnExchangeClient,
  fetchReturnsClient,
} from "@/lib/firebase/commerce";

interface ReturnsManagementPanelProps {
  onNotify: (msg: string) => void;
}

export function ReturnsManagementPanel({ onNotify }: ReturnsManagementPanelProps) {
  const [requests, setRequests] = useState<ReturnExchangeRequest[]>([]);
  const [selected, setSelected] = useState<ReturnExchangeRequest | null>(null);
  const [status, setStatus] = useState<ReturnExchangeStatus>("approved");
  const [condition, setCondition] = useState<"resellable" | "damaged" | "">("");
  const [pickupAwb, setPickupAwb] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const list = await fetchReturnsClient();
    setRequests(list);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await adminProcessReturnExchangeClient({
        returnId: selected.id,
        status,
        inspectionCondition: condition || undefined,
        pickupAwb: pickupAwb.trim() || undefined,
        adminNotes: adminNotes.trim() || undefined,
      });
      await load();
      setSelected(null);
      onNotify(
        `Return/Exchange for ${selected.orderNumber} updated to ${status.replace(/_/g, " ")}`
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Requests", value: requests.length },
          {
            label: "Pending Review",
            value: requests.filter((r) => r.status === "requested").length,
          },
          {
            label: "Size Exchanges",
            value: requests.filter((r) => r.type === "exchange").length,
          },
          {
            label: "Restocked After QC",
            value: requests.filter((r) => r.restocked).length,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-neutral-200 bg-white p-4"
          >
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">
              {kpi.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-neutral-900">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
        {requests.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">
            <RotateCcw className="w-6 h-6 mx-auto mb-2 text-neutral-400" />
            No customer return or size-exchange requests yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b text-[10px] uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Type &amp; Items</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono font-semibold">
                      {r.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.customerName}</p>
                      <p className="text-[10px] text-neutral-500">{r.customerPhone}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="uppercase text-[10px] font-semibold px-2 py-0.5 rounded bg-neutral-100">
                        {r.type}
                      </span>
                      <p className="mt-1 text-[11px] text-neutral-600">
                        {r.items
                          .map(
                            (i) =>
                              `${i.name} (${i.size}${i.exchangeSize ? ` → ${i.exchangeSize}` : ""})`
                          )
                          .join(", ")}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-neutral-700">{r.reason}</td>
                    <td className="px-4 py-3">
                      <span className="uppercase text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#211A16] text-white">
                        {r.status.replace(/_/g, " ")}
                      </span>
                      {r.restocked && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-emerald-700">
                          <PackageCheck className="w-3 h-3" /> Restocked
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(r);
                          setStatus(r.status);
                          setCondition(r.inspectionCondition || "");
                          setPickupAwb(r.pickupAwb || "");
                          setAdminNotes(r.adminNotes || "");
                        }}
                        className="px-3 py-1.5 border border-neutral-300 rounded-md hover:bg-neutral-100 cursor-pointer"
                      >
                        Process
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setSelected(null)}
          />
          <form
            onSubmit={handleSave}
            className="relative w-full max-w-lg rounded-2xl bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-semibold text-base text-neutral-900">
              Process {selected.type === "exchange" ? "Size Exchange" : "Return"} —{" "}
              {selected.orderNumber}
            </h3>
            <p className="text-xs text-neutral-600">
              Reason: <strong>{selected.reason}</strong>
              {selected.comments ? ` · "${selected.comments}"` : ""}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-neutral-600 mb-1">
                  Workflow Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ReturnExchangeStatus)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                >
                  <option value="requested">Requested</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="pickup_scheduled">Pickup Scheduled</option>
                  <option value="in_transit">Return In Transit</option>
                  <option value="received">Received at Warehouse</option>
                  <option value="inspected_resellable">Inspected — Resellable</option>
                  <option value="inspected_damaged">Inspected — Damaged</option>
                  <option value="refunded">Refunded</option>
                  <option value="exchanged">Replacement Shipped</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-neutral-600 mb-1">
                  Physical QC Inspection (Restock Gate)
                </label>
                <select
                  value={condition}
                  onChange={(e) =>
                    setCondition(e.target.value as "resellable" | "damaged" | "")
                  }
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                >
                  <option value="">Not inspected yet</option>
                  <option value="resellable">Resellable (Restock Inventory)</option>
                  <option value="damaged">Damaged (Do NOT Restock)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Reverse Pickup AWB (Optional)
              </label>
              <input
                value={pickupAwb}
                onChange={(e) => setPickupAwb(e.target.value)}
                placeholder="Courier reverse pickup AWB"
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-600 mb-1">
                Admin Inspection Notes
              </label>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Notes recorded on this return/exchange..."
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs border rounded-lg cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" /> Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs bg-[#211A16] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saving ? "Saving..." : "Update Request"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
