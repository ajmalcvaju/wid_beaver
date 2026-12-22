"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  FileText,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  PackagePlus,
} from "lucide-react";
import * as XLSX from "xlsx";
import { auth } from "@/lib/firebase/client";
import { adminAdjustInventoryClient } from "@/lib/firebase/commerce";
import { saveProduct } from "@/lib/firebase/firestore";
import { formatPrice } from "@/lib/format";
import {
  formatVariantOptionLabel,
  matchBillItemToVariant,
  type ParsedPurchaseBillItem,
} from "@/lib/inventory/parsePurchaseBill";
import type { Product } from "@/types/ecommerce";

interface PurchaseBillImportModalProps {
  products: Product[];
  adminUid: string;
  onClose: () => void;
  onApplied: (updatedProducts: Product[], summaryMsg: string) => Promise<void> | void;
}

interface MappedBillRow extends ParsedPurchaseBillItem {
  selected: boolean;
  productId: string;
  variantId: string;
  matchConfidence?: "high" | "medium" | "low";
}

export function PurchaseBillImportModal({
  products,
  adminUid,
  onClose,
  onApplied,
}: PurchaseBillImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [invoiceRef, setInvoiceRef] = useState("");
  const [rawText, setRawText] = useState("");
  const [showRawText, setShowRawText] = useState(false);
  const [rows, setRows] = useState<MappedBillRow[]>([]);

  const allVariantOptions = useMemo(() => {
    return products.flatMap((p) =>
      p.variants.map((v) => ({
        key: `${p.id}::${v.id}`,
        productId: p.id,
        variantId: v.id,
        product: p,
        variant: v,
        label: formatVariantOptionLabel(p, v),
      }))
    );
  }, [products]);

  function mapParsedItems(items: ParsedPurchaseBillItem[]): MappedBillRow[] {
    return items.map((item) => {
      const match = matchBillItemToVariant(item.itemName, products);
      return {
        ...item,
        selected: true,
        productId: match?.productId || "",
        variantId: match?.variantId || "",
        matchConfidence: match?.confidence,
      };
    });
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setFileName(file.name);
    setParsing(true);
    setRows([]);
    setRawText("");

    try {
      const lower = file.name.toLowerCase();

      if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv")) {
        // Parse Excel / CSV in browser
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: "",
        });

        const parsed: ParsedPurchaseBillItem[] = [];
        jsonRows.forEach((r, idx) => {
          const entries = Object.entries(r);
          let itemName = "";
          let hsn = "";
          let qty = 0;
          let rate: number | undefined;
          let taxable: number | undefined;
          let gstPercent: number | undefined;
          let igst: number | undefined;
          let amount: number | undefined;

          for (const [k, v] of entries) {
            const key = k.trim().toLowerCase();
            const valStr = String(v ?? "").trim();
            const num = Number(valStr.replace(/[₹,\s%]/g, ""));
            if (!itemName && (key.includes("item") || key.includes("product") || key.includes("desc") || key.includes("particular"))) {
              itemName = valStr;
            } else if (!hsn && key.includes("hsn")) {
              hsn = valStr;
            } else if (!qty && (key.includes("qty") || key.includes("quantity"))) {
              qty = Math.round(num) || 0;
            } else if (rate === undefined && key.includes("rate")) {
              rate = Number.isFinite(num) ? num : undefined;
            } else if (taxable === undefined && key.includes("taxable")) {
              taxable = Number.isFinite(num) ? num : undefined;
            } else if (gstPercent === undefined && key.includes("gst") && !key.includes("igst")) {
              gstPercent = Number.isFinite(num) ? num : undefined;
            } else if (igst === undefined && (key.includes("igst") || key.includes("tax"))) {
              igst = Number.isFinite(num) ? num : undefined;
            } else if (amount === undefined && (key.includes("amount") || key.includes("total"))) {
              amount = Number.isFinite(num) ? num : undefined;
            }
          }

          if (itemName && qty > 0) {
            parsed.push({
              id: `xls-row-${idx}-${Date.now()}`,
              rowNo: idx + 1,
              itemName,
              hsn: hsn || undefined,
              qty,
              rate,
              taxable,
              gstPercent,
              igst,
              amount,
            });
          }
        });

        setInvoiceRef(`Purchase Bill: ${file.name.replace(/\.(xlsx|xls|csv)$/i, "")}`);
        setRows(mapParsedItems(parsed));
        if (parsed.length === 0) {
          setError(
            "No line items found in this spreadsheet. Ensure it has 'Item' and 'Qty' columns, or add rows manually below."
          );
        }
        return;
      }

      // PDF upload → server-side parser
      const token = await auth?.currentUser?.getIdToken();
      if (!token) {
        throw new Error("Admin session missing. Please re-sign in.");
      }

      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/inventory/parse-bill/", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const data = (await res.json()) as {
        error?: string;
        invoiceNumber?: string;
        invoiceDate?: string;
        items?: ParsedPurchaseBillItem[];
        rawText?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || "Failed to parse PDF purchase bill.");
      }

      setRawText(data.rawText || "");
      const refParts = ["Purchase Bill"];
      if (data.invoiceNumber) refParts.push(`#${data.invoiceNumber}`);
      if (data.invoiceDate) refParts.push(`(${data.invoiceDate})`);
      if (refParts.length === 1) refParts.push(file.name.replace(/\.pdf$/i, ""));
      setInvoiceRef(refParts.join(" "));

      const mapped = mapParsedItems(data.items || []);
      setRows(mapped);

      if (data.error) {
        setError(data.error);
      } else if (mapped.length === 0) {
        setError(
          "Could not automatically detect line items from this PDF layout. Click 'View Extracted PDF Text' below to check the text, or click '+ Add Row' to enter items."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to read purchase bill file."
      );
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function updateRow(id: string, patch: Partial<MappedBillRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function addManualRow() {
    setRows((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        rowNo: prev.length + 1,
        itemName: "New Purchase Item",
        qty: 10,
        selected: true,
        productId: "",
        variantId: "",
      },
    ]);
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  const readyRows = rows.filter(
    (r) => r.selected && r.productId && r.variantId && r.qty > 0
  );
  const totalUnitsToAdd = readyRows.reduce((s, r) => s + r.qty, 0);
  const totalBillAmount = readyRows.reduce((s, r) => s + (r.amount || 0), 0);

  async function handleApplyInventory() {
    if (readyRows.length === 0) {
      setError("Select a store product variant for at least one checked row.");
      return;
    }

    setApplying(true);
    setError("");
    try {
      const reasonText =
        invoiceRef.trim() || `Purchase Bill Import (${fileName || "Manual"})`;

      // Clone products so multiple rows updating different variants of the same product merge cleanly
      const productMap = new Map<string, Product>(
        products.map((p) => [
          p.id,
          { ...p, variants: p.variants.map((v) => ({ ...v })) },
        ])
      );
      const touchedProductIds = new Set<string>();

      for (const row of readyRows) {
        const prod = productMap.get(row.productId);
        if (!prod) continue;
        const variant = prod.variants.find((v) => v.id === row.variantId);
        if (!variant) continue;

        const { newAvailable } = await adminAdjustInventoryClient({
          productId: prod.id,
          productName: prod.name,
          variantId: variant.id,
          sku: variant.sku,
          size: variant.size,
          previousAvailable: variant.inventory,
          quantityDelta: row.qty,
          type: "restock",
          reason: `${reasonText}${row.hsn ? ` · HSN ${row.hsn}` : ""}${
            row.rate ? ` · Rate ₹${row.rate}` : ""
          }`,
          actorUid: adminUid,
        });

        variant.inventory = newAvailable;
        touchedProductIds.add(prod.id);
      }

      // Persist all touched products to Firestore
      for (const pid of touchedProductIds) {
        const updated = productMap.get(pid);
        if (updated) {
          await saveProduct(updated);
        }
      }

      const nextProducts = products.map((p) => productMap.get(p.id) || p);
      await onApplied(
        nextProducts,
        `Imported +${totalUnitsToAdd} units across ${readyRows.length} SKU${
          readyRows.length === 1 ? "" : "s"
        } from purchase bill!`
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update inventory."
      );
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={() => !applying && onClose()}
      />
      <div className="relative w-full max-w-[1040px] max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 bg-neutral-50 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#211A16] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#A98B5E]" />
              Import Inventory from Purchase Bill (PDF / Excel)
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Supports Indian GST bills (# | Item | HSN/SAC | Qty | Rate | Taxable | GST % | IGST | Amount).
            </p>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Upload Dropzone */}
          <div className="rounded-xl border-2 border-dashed border-[#D8CFC4] bg-[#FAF8F5] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-xl bg-white border border-[#E5DDD3] flex items-center justify-center shrink-0">
                <Upload className="w-5 h-5 text-[#A98B5E]" />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#211A16]">
                  {fileName ? `Loaded: ${fileName}` : "Upload Supplier Purchase Bill"}
                </p>
                <p className="text-xs text-neutral-500">
                  Accepts <strong>.PDF</strong>, <strong>.XLSX</strong>, <strong>.XLS</strong>, or <strong>.CSV</strong> (max 15 MB)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer">
                {parsing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Reading Bill...
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5 text-[#A98B5E]" />
                    {fileName ? "Upload Another Bill" : "Choose PDF / Excel"}
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleFileSelect}
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Bill Reference / Audit Reason */}
          {(rows.length > 0 || fileName) && (
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-[260px]">
                <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                  Bill Reference / Audit Reason (Saved in Inventory Ledger)
                </label>
                <input
                  value={invoiceRef}
                  onChange={(e) => setInvoiceRef(e.target.value)}
                  placeholder="e.g. Purchase Bill #INV-2026-042"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                />
              </div>
              <button
                type="button"
                onClick={addManualRow}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row Manually
              </button>
            </div>
          )}

          {/* Parsed Rows Mapping Table */}
          {rows.length > 0 && (
            <div className="rounded-xl border border-neutral-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-3 py-2.5 w-8"></th>
                      <th className="px-3 py-2.5">Bill Item &amp; HSN</th>
                      <th className="px-3 py-2.5 min-w-[260px]">
                        Map to Store Product Variant *
                      </th>
                      <th className="px-3 py-2.5 w-24 text-center">Qty (+)</th>
                      <th className="px-3 py-2.5 text-right">Rate / Amount</th>
                      <th className="px-3 py-2.5 text-right">New Stock</th>
                      <th className="px-2 py-2.5 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rows.map((row) => {
                      const selectedOpt = allVariantOptions.find(
                        (o) =>
                          o.productId === row.productId &&
                          o.variantId === row.variantId
                      );
                      const currentStock = selectedOpt?.variant.inventory ?? null;
                      const projected =
                        currentStock !== null ? currentStock + (row.qty || 0) : null;

                      return (
                        <tr
                          key={row.id}
                          className={row.selected ? "bg-white" : "bg-neutral-50/70 opacity-60"}
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={(e) =>
                                updateRow(row.id, { selected: e.target.checked })
                              }
                              className="w-4 h-4 accent-[#211A16] cursor-pointer"
                            />
                          </td>

                          <td className="px-3 py-2.5">
                            <input
                              value={row.itemName}
                              onChange={(e) =>
                                updateRow(row.id, { itemName: e.target.value })
                              }
                              className="w-full font-medium text-[#211A16] bg-transparent border-b border-transparent focus:border-neutral-300 focus:outline-none"
                            />
                            <div className="flex items-center gap-2 mt-0.5 text-[10px] text-neutral-500">
                              {row.hsn && <span>HSN: {row.hsn}</span>}
                              {row.gstPercent !== undefined && (
                                <span>GST: {row.gstPercent}%</span>
                              )}
                              {row.matchConfidence === "high" && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3 h-3" /> Auto-matched
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-3 py-2.5">
                            <select
                              value={
                                row.productId && row.variantId
                                  ? `${row.productId}::${row.variantId}`
                                  : ""
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) {
                                  updateRow(row.id, {
                                    productId: "",
                                    variantId: "",
                                    matchConfidence: undefined,
                                  });
                                  return;
                                }
                                const [pid, vid] = val.split("::");
                                updateRow(row.id, {
                                  productId: pid,
                                  variantId: vid,
                                });
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs ${
                                row.selected && (!row.productId || !row.variantId)
                                  ? "border-amber-400 bg-amber-50/50"
                                  : "border-neutral-300 bg-white"
                              }`}
                            >
                              <option value="">— Select Product / Colour / Size —</option>
                              {allVariantOptions.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="px-3 py-2.5">
                            <input
                              type="number"
                              min={1}
                              value={row.qty}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  qty: Math.max(1, Math.trunc(Number(e.target.value) || 0)),
                                })
                              }
                              className="w-20 px-2 py-1.5 border border-neutral-300 rounded-lg text-center font-semibold text-emerald-700"
                            />
                          </td>

                          <td className="px-3 py-2.5 text-right whitespace-nowrap text-neutral-600">
                            {row.rate !== undefined && (
                              <span className="block text-[11px]">
                                ₹{row.rate.toFixed(2)}
                              </span>
                            )}
                            {row.amount !== undefined && (
                              <span className="block font-semibold text-[#211A16]">
                                {formatPrice(Math.round(row.amount))}
                              </span>
                            )}
                          </td>

                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            {projected !== null ? (
                              <span className="text-[11px] text-neutral-600">
                                {currentStock} →{" "}
                                <strong className="text-emerald-700 text-xs">
                                  {projected}
                                </strong>
                              </span>
                            ) : (
                              <span className="text-[11px] text-neutral-400">—</span>
                            )}
                          </td>

                          <td className="px-2 py-2.5">
                            <button
                              type="button"
                              onClick={() => removeRow(row.id)}
                              className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                              title="Remove row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

          {/* Collapsible Raw PDF Text for Troubleshooting */}
          {rawText && (
            <div className="rounded-lg border border-neutral-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className="w-full px-4 py-2.5 bg-neutral-50 text-xs font-medium text-neutral-600 flex items-center justify-between hover:bg-neutral-100 cursor-pointer"
              >
                <span>View Extracted PDF Text (for verification)</span>
                {showRawText ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
              {showRawText && (
                <pre className="p-4 text-[11px] font-mono text-neutral-700 bg-white max-h-48 overflow-auto whitespace-pre-wrap">
                  {rawText}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-neutral-600">
            Ready to restock{" "}
            <strong className="text-[#211A16]">{readyRows.length}</strong> SKU
            {readyRows.length === 1 ? "" : "s"} (
            <strong className="text-emerald-700">+{totalUnitsToAdd} units</strong>)
            {totalBillAmount > 0 && (
              <span> · Bill Total: {formatPrice(Math.round(totalBillAmount))}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={applying}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-300 bg-white text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applying || readyRows.length === 0}
              onClick={() => void handleApplyInventory()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#211A16] text-white text-xs font-semibold uppercase tracking-wider hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
            >
              {applying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Updating Stock...
                </>
              ) : (
                <>
                  <PackagePlus className="w-3.5 h-3.5 text-[#A98B5E]" />
                  Add +{totalUnitsToAdd} Units to Inventory
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
