"use client";

import React, { useMemo, useState } from "react";
import { Search, Eye, X, Truck, Clock, MessageSquare, ExternalLink, FileText, Download } from "lucide-react";
import type { Order, OrderStatus, PaymentStatus } from "@/types/ecommerce";
import { adminUpdateOrderStatusClient } from "@/lib/firebase/payments";
import { auth } from "@/lib/firebase/client";
import { openGstInvoicePrintView } from "@/lib/invoices/gstInvoice";
import { formatPrice } from "@/lib/format";

interface OrderManagementPanelProps {
  orders: Order[];
  adminUid: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const ALL_ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancellation_requested",
  "cancelled",
  "return_requested",
  "return_approved",
  "return_rejected",
  "pickup_scheduled",
  "return_in_transit",
  "return_received",
  "returned",
  "partially_refunded",
  "refunded",
  "payment_failed",
  "delivery_failed",
  "rto_initiated",
  "rto_delivered",
];

const PAGE_SIZE = 10;

export function OrderManagementPanel({
  orders,
  adminUid,
  onRefresh,
  onNotify,
}: OrderManagementPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [paymentFilter, setPaymentFilter] = useState<PaymentStatus | "ALL">("ALL");
  const [methodFilter, setMethodFilter] = useState<"ALL" | "cod" | "online">("ALL");
  const [page, setPage] = useState(1);

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<OrderStatus>("confirmed");
  const [remarks, setRemarks] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [shippingCarrier, setShippingCarrier] = useState("");
  const [estDelivery, setEstDelivery] = useState("");
  const [sendWhatsApp, setSendWhatsApp] = useState(true);
  const [customTrackingUrl, setCustomTrackingUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [shippingViaSR, setShippingViaSR] = useState(false);

  const stats = useMemo(() => {
    let revenue = 0;
    let collected = 0;
    let pendingAmt = 0;
    let refunded = 0;

    for (const o of orders) {
      revenue += o.total;
      const paid =
        o.amountPaid ??
        (o.paymentStatus === "paid" || o.paymentStatus === "successful"
          ? o.total
          : 0);
      collected += paid;
      refunded += o.refundAmount ?? (o.status === "refunded" ? o.total : 0);
      if (o.status !== "cancelled" && o.status !== "refunded") {
        pendingAmt += Math.max(0, o.total - paid);
      }
    }

    return {
      total: orders.length,
      confirmed: orders.filter((o) => o.status === "confirmed" || o.status === "pending").length,
      processing: orders.filter((o) => o.status === "processing" || o.status === "packed").length,
      shipped: orders.filter((o) => o.status === "shipped" || o.status === "out_for_delivery").length,
      delivered: orders.filter((o) => o.status === "delivered").length,
      cancelled: orders.filter((o) => o.status === "cancelled").length,
      returns: orders.filter(
        (o) =>
          o.status === "return_requested" ||
          o.status === "returned" ||
          o.status === "refunded"
      ).length,
      revenue,
      collected,
      pendingAmt,
      refunded,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    let list = [...orders];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(q) ||
          o.shippingAddress.fullName.toLowerCase().includes(q) ||
          o.shippingAddress.phone.toLowerCase().includes(q) ||
          o.items.some((i) => i.name.toLowerCase().includes(q))
      );
    }
    if (statusFilter !== "ALL") list = list.filter((o) => o.status === statusFilter);
    if (paymentFilter !== "ALL")
      list = list.filter((o) => o.paymentStatus === paymentFilter);
    if (methodFilter !== "ALL")
      list = list.filter((o) => o.paymentMethod === methodFilter);

    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orders, search, statusFilter, paymentFilter, methodFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || null;

  function openOrder(o: Order) {
    setSelectedOrderId(o.id);
    setNewStatus(o.status);
    setRemarks("");
    setTrackingNumber(o.trackingNumber || "");
    setShippingCarrier(o.shippingCarrier || "");
    setEstDelivery(o.estimatedDeliveryDate || "");
    setSendWhatsApp(Boolean(o.shippingAddress.phone));
    setCustomTrackingUrl(
      `https://wildbeaver.in/track-order?order=${encodeURIComponent(o.orderNumber)}`
    );
  }

  async function handleShipViaShiprocket() {
    if (!selectedOrder || !auth?.currentUser) return;
    setShippingViaSR(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch("/api/shipping/shiprocket/ship/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          action: "ship",
          sendWhatsApp,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        awbCode?: string;
        courierName?: string;
        labelUrl?: string;
        shiprocketOrderId?: number;
        warnings?: string[];
        whatsappSent?: boolean;
      };
      if (!res.ok) {
        onNotify(`Shiprocket error: ${data.error || "Unable to create shipment"}`);
        return;
      }
      if (data.awbCode) setTrackingNumber(data.awbCode);
      if (data.courierName) setShippingCarrier(data.courierName);
      if (data.awbCode) setNewStatus("shipped");
      await onRefresh();
      if (data.awbCode) {
        onNotify(
          `Shipped via Shiprocket (${data.courierName} · AWB: ${data.awbCode})${
            data.whatsappSent ? " + WhatsApp sent!" : ""
          }`
        );
      } else {
        onNotify(
          `Order #${data.shiprocketOrderId} created in Shiprocket. ${
            data.warnings?.[0] || "Recharge Shiprocket wallet to assign AWB."
          }`
        );
      }
    } catch (err) {
      onNotify(`Shiprocket error: ${(err as Error).message}`);
    } finally {
      setShippingViaSR(false);
    }
  }

  async function handleDownloadShiprocketLabel() {
    if (!selectedOrder) return;
    if (selectedOrder.shippingLabelUrl) {
      window.open(selectedOrder.shippingLabelUrl, "_blank", "noopener,noreferrer");
      return;
    }
    if (!auth?.currentUser) return;
    setShippingViaSR(true);
    try {
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch("/api/shipping/shiprocket/ship/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orderId: selectedOrder.id,
          action: "label",
        }),
      });
      const data = (await res.json()) as { labelUrl?: string; error?: string };
      if (!res.ok || !data.labelUrl) {
        onNotify(`Label error: ${data.error || "Unable to generate PDF label"}`);
        return;
      }
      await onRefresh();
      window.open(data.labelUrl, "_blank", "noopener,noreferrer");
    } finally {
      setShippingViaSR(false);
    }
  }

  async function handleSaveStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    setSaving(true);
    try {
      const res = await adminUpdateOrderStatusClient({
        orderId: selectedOrder.id,
        status: newStatus,
        remarks,
        trackingNumber,
        shippingCarrier,
        estimatedDeliveryDate: estDelivery,
        sendWhatsApp,
        customTrackingUrl: customTrackingUrl.trim() || undefined,
        adminUid,
      });
      await onRefresh();
      setRemarks("");
      const statusText = newStatus.replace(/_/g, " ");
      if (sendWhatsApp && res?.whatsappSent) {
        onNotify(
          `Order ${selectedOrder.orderNumber} updated to ${statusText} + WhatsApp tracking sent!`
        );
      } else if (sendWhatsApp && res?.whatsappError) {
        onNotify(
          `Order updated to ${statusText} (WhatsApp failed: ${res.whatsappError})`
        );
      } else {
        onNotify(`Order ${selectedOrder.orderNumber} updated to ${statusText}`);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Order & Financial Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: "Total Orders", value: stats.total },
          { label: "New / Confirmed", value: stats.confirmed },
          { label: "Processing", value: stats.processing },
          { label: "Shipped", value: stats.shipped },
          { label: "Delivered", value: stats.delivered },
          { label: "Cancelled / Ret.", value: stats.cancelled + stats.returns },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white rounded-xl border border-neutral-200 p-4"
          >
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">
              {s.label}
            </p>
            <p className="mt-1 text-xl font-semibold text-neutral-900">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Revenue", value: formatPrice(stats.revenue) },
          { label: "Amount Collected", value: formatPrice(stats.collected) },
          { label: "Pending Payments", value: formatPrice(stats.pendingAmt) },
          { label: "Total Refunded", value: formatPrice(stats.refunded) },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white rounded-xl border border-neutral-200 p-4"
          >
            <p className="text-[10px] uppercase tracking-wider text-neutral-500">
              {s.label}
            </p>
            <p className="mt-1 text-lg font-semibold text-neutral-900">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-neutral-200 p-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            const headers = [
              "Order Number",
              "Date",
              "Customer",
              "Phone",
              "Total",
              "Payment Method",
              "Payment Status",
              "Order Status",
            ];
            const csvRows = [
              headers.join(","),
              ...filtered.map((o) =>
                [
                  o.orderNumber,
                  new Date(o.createdAt).toISOString().split("T")[0],
                  `"${o.shippingAddress.fullName.replace(/"/g, '""')}"`,
                  o.shippingAddress.phone,
                  o.total,
                  o.paymentMethod,
                  o.paymentStatus,
                  o.status,
                ].join(",")
              ),
            ];
            const blob = new Blob([csvRows.join("\n")], {
              type: "text/csv;charset=utf-8;",
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `wildbeaver-orders-${new Date().toISOString().split("T")[0]}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            onNotify(`Exported ${filtered.length} orders to CSV`);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-neutral-300 rounded-lg hover:bg-neutral-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by Order ID, customer name, phone, or product..."
            className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as OrderStatus | "ALL");
            setPage(1);
          }}
          className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
        >
          <option value="ALL">All Order Statuses</option>
          {ALL_ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ").toUpperCase()}
            </option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value as PaymentStatus | "ALL");
            setPage(1);
          }}
          className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
        >
          <option value="ALL">All Payment Statuses</option>
          <option value="pending">Pending</option>
          <option value="successful">Successful</option>
          <option value="paid">Paid</option>
          <option value="failed">Failed</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="refunded">Refunded</option>
        </select>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
          className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
        >
          <option value="ALL">All Methods</option>
          <option value="cod">COD</option>
          <option value="online">Online</option>
        </select>
      </div>

      {/* Order Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        {paginated.length === 0 ? (
          <p className="py-14 text-center text-sm text-neutral-500">
            No orders match your filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-[11px] uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Order Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {paginated.map((o) => (
                  <tr key={o.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-semibold text-neutral-900">
                      {o.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-neutral-900">
                        {o.shippingAddress.fullName}
                      </p>
                      <p className="text-[10px] text-neutral-500">
                        {o.shippingAddress.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3 max-w-[200px] truncate">
                      {o.items
                        .map((i) => `${i.name} (${i.size}) ×${i.quantity}`)
                        .join(", ")}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatPrice(o.total)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="uppercase font-medium text-[10px] px-2 py-0.5 rounded bg-neutral-100">
                        {o.paymentMethod} · {o.paymentStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="uppercase font-semibold text-[10px] px-2.5 py-0.5 rounded-full bg-[#211A16] text-white">
                        {o.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-neutral-500 whitespace-nowrap">
                      {new Date(o.createdAt).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openOrder(o)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 rounded-md hover:bg-neutral-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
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

      {/* Order Details & Status Update Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSelectedOrderId(null)}
          />
          <div className="relative w-full max-w-[820px] max-h-[92vh] bg-white rounded-2xl shadow-2xl overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between border-b pb-4">
              <div>
                <h3 className="font-semibold text-lg text-neutral-900">
                  Order {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-neutral-500">
                  Placed {new Date(selectedOrder.createdAt).toLocaleString("en-IN")} ·
                  Payment Status:{" "}
                  <strong className="uppercase">{selectedOrder.paymentStatus}</strong>{" "}
                  (managed independently in Payment Management)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openGstInvoicePrintView(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-neutral-300 rounded-lg hover:bg-neutral-100 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#A98B5E]" />
                  GST Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="p-1 rounded hover:bg-neutral-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Customer & Calculation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                <p className="font-semibold text-neutral-800">
                  Customer &amp; Shipping
                </p>
                <p>{selectedOrder.shippingAddress.fullName}</p>
                <p>{selectedOrder.shippingAddress.phone}</p>
                <p>{selectedOrder.shippingAddress.email}</p>
                <p className="text-neutral-600 pt-1">
                  {selectedOrder.shippingAddress.line1},{" "}
                  {selectedOrder.shippingAddress.city},{" "}
                  {selectedOrder.shippingAddress.state}{" "}
                  {selectedOrder.shippingAddress.postalCode}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                <p className="font-semibold text-neutral-800">Order Calculation</p>
                <p className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatPrice(selectedOrder.subtotal)}</span>
                </p>
                <p className="flex justify-between">
                  <span>Discount:</span>
                  <span>−{formatPrice(selectedOrder.discount)}</span>
                </p>
                <p className="flex justify-between">
                  <span>Shipping:</span>
                  <span>{formatPrice(selectedOrder.shippingCost)}</span>
                </p>
                <p className="flex justify-between font-semibold text-sm pt-1 border-t">
                  <span>Grand Total:</span>
                  <span>{formatPrice(selectedOrder.total)}</span>
                </p>
              </div>
            </div>

            {/* Products */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-neutral-500">
                Items ({selectedOrder.items.length})
              </p>
              <div className="divide-y border rounded-xl">
                {selectedOrder.items.map((item) => (
                  <div
                    key={item.variantId}
                    className="p-3 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-10 h-12 rounded object-cover border"
                      />
                      <div>
                        <p className="font-semibold">{item.name}</p>
                        <p className="text-neutral-500">
                          Size {item.size} · {item.color} · SKU {item.sku}
                        </p>
                      </div>
                    </div>
                    <p className="font-medium">
                      {item.quantity} × {formatPrice(item.price)} ={" "}
                      {formatPrice(item.price * item.quantity)}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Shiprocket 1-Click Courier Dispatch & PDF Label */}
            <div className="p-4 rounded-xl border border-[#DFD6CB] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#211A16] flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-[#A98B5E]" />
                  Shiprocket Courier Dispatch
                </p>
                {selectedOrder.shiprocketShipmentId ? (
                  <p className="text-[11.5px] text-neutral-600">
                    SR Order #{selectedOrder.shiprocketOrderId} · Shipment #
                    {selectedOrder.shiprocketShipmentId}
                    {selectedOrder.trackingNumber
                      ? ` · AWB: ${selectedOrder.trackingNumber}`
                      : ""}
                  </p>
                ) : (
                  <p className="text-[11.5px] text-neutral-600">
                    1-click create order, assign courier AWB, schedule Kozhikode pickup &amp; generate PDF shipping label.
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {selectedOrder.shiprocketShipmentId ? (
                  <button
                    type="button"
                    disabled={shippingViaSR}
                    onClick={handleDownloadShiprocketLabel}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#211A16] text-white text-[11px] font-medium uppercase tracking-wider px-4 py-2 hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {shippingViaSR ? "Loading Label..." : "Download PDF Label"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={shippingViaSR}
                    onClick={handleShipViaShiprocket}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#211A16] text-white text-[11px] font-medium uppercase tracking-wider px-4 py-2 hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
                  >
                    <Truck className="w-3.5 h-3.5 text-[#A98B5E]" />
                    {shippingViaSR ? "Booking Shiprocket..." : "Ship via Shiprocket"}
                  </button>
                )}
              </div>
            </div>

            {/* Update Order Status Form */}
            <form
              onSubmit={handleSaveStatus}
              className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 space-y-3"
            >
              <p className="text-xs font-semibold uppercase text-neutral-800 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-[#A98B5E]" />
                Update Order Status &amp; Tracking
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-neutral-600 mb-1">
                    Order Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs uppercase font-medium"
                  >
                    {ALL_ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-600 mb-1">
                    Shipping Carrier
                  </label>
                  <input
                    value={shippingCarrier}
                    onChange={(e) => setShippingCarrier(e.target.value)}
                    placeholder="e.g. Delhivery / BlueDart"
                    className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-600 mb-1">
                    Tracking Number
                  </label>
                  <input
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="AWB / Tracking ID"
                    className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-600 mb-1">
                    Estimated Delivery Date
                  </label>
                  <input
                    type="date"
                    value={estDelivery}
                    onChange={(e) => setEstDelivery(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs"
                  />
                </div>
              </div>
              <input
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Status change remarks (recorded in timeline & audit log)"
                className="w-full px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs"
              />

              {/* WhatsApp Order Tracking Notification (wildbeaver_order_update) */}
              <div className="rounded-xl border border-[#E5DED4] bg-white p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-[#211A16] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendWhatsApp}
                      onChange={(e) => setSendWhatsApp(e.target.checked)}
                      disabled={!selectedOrder.shippingAddress.phone}
                      className="accent-[#211A16]"
                    />
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      Send WhatsApp tracking update (
                      <code className="text-[11px] bg-neutral-100 px-1 rounded">
                        wildbeaver_order_update
                      </code>
                      ) to{" "}
                      <strong>
                        {selectedOrder.shippingAddress.phone || "No phone on file"}
                      </strong>
                    </span>
                  </label>
                </div>

                {sendWhatsApp && selectedOrder.shippingAddress.phone && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] text-neutral-600 mb-1">
                        Tracking URL sent in message ({"{{3}}"})
                      </label>
                      <input
                        type="url"
                        value={customTrackingUrl}
                        onChange={(e) => setCustomTrackingUrl(e.target.value)}
                        placeholder="https://wildbeaver.in/track-order"
                        className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-300 rounded-lg text-xs"
                      />
                    </div>

                    {/* Live Preview matching wildbeaver_order_update */}
                    <div className="rounded-lg bg-[#ECE5DD] p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5B4F46] mb-1.5">
                        WhatsApp Message Preview
                      </p>
                      <div className="rounded-lg bg-white shadow-sm overflow-hidden text-[12px] text-[#111B21]">
                        <div className="p-3 space-y-1.5 leading-relaxed">
                          <p className="font-bold">WildBeaver Order Update</p>
                          <p>
                            Hi! Your WildBeaver order{" "}
                            <strong>{selectedOrder.orderNumber}</strong> status has
                            been updated to:{" "}
                            <strong>
                              {newStatus
                                .replace(/_/g, " ")
                                .replace(/\b\w/g, (c) => c.toUpperCase())}
                            </strong>
                            .
                          </p>
                          <p className="break-all">
                            Track your live order status here:{" "}
                            <span className="text-[#027EB5]">
                              {customTrackingUrl || "https://wildbeaver.in/track-order"}
                            </span>
                          </p>
                          <p>Thank you for shopping with WildBeaver.</p>
                          <p className="text-[10px] text-[#667781]">
                            WildBeaver — Built Wild. Live Free.
                          </p>
                        </div>
                        <div className="border-t border-neutral-100 py-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#00A5F4]">
                          <ExternalLink className="w-3 h-3" />
                          Track Order
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="bg-[#211A16] text-white text-xs uppercase tracking-wider px-5 py-2.5 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? "Updating..."
                  : sendWhatsApp && selectedOrder.shippingAddress.phone
                    ? "Update Status & Send WhatsApp"
                    : "Update Order Status"}
              </button>
            </form>

            {/* Chronological Order Timeline */}
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase text-neutral-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#A98B5E]" />
                Order Timeline
              </p>
              <div className="space-y-2">
                {(selectedOrder.statusHistory || []).map((h, i) => (
                  <div
                    key={h.changedAt + i}
                    className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs flex justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold uppercase text-neutral-900">
                        {h.previousStatus} → {h.newStatus.replace(/_/g, " ")}
                      </p>
                      <p className="text-neutral-500">
                        By {h.changedBy}
                        {h.remarks ? ` · ${h.remarks}` : ""}
                      </p>
                    </div>
                    <span className="text-[10px] text-neutral-400 shrink-0">
                      {new Date(h.changedAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
