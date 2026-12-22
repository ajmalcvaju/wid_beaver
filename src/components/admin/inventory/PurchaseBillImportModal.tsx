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
  Sparkles,
} from "lucide-react";
import * as XLSX from "xlsx";
import { auth } from "@/lib/firebase/client";
import { adminAdjustInventoryClient } from "@/lib/firebase/commerce";
import { saveProduct } from "@/lib/firebase/firestore";
import { formatPrice } from "@/lib/format";
import {
  formatVariantOptionLabel,
  guessColorHex,
  matchBillItemToVariant,
  parseItemAttributes,
  type ParsedPurchaseBillItem,
} from "@/lib/inventory/parsePurchaseBill";
import type { Product, ProductVariant, TeeSize } from "@/types/ecommerce";

interface PurchaseBillImportModalProps {
  products: Product[];
  adminUid: string;
  onClose: () => void;
  onApplied: (updatedProducts: Product[], summaryMsg: string) => Promise<void> | void;
}

const ALL_SIZES: TeeSize[] = ["S", "M", "L", "XL", "XXL"];

interface MappedBillRow extends ParsedPurchaseBillItem {
  selected: boolean;
  action: "existing" | "create";
  productId: string;
  variantId: string;
  matchConfidence?: "high" | "medium" | "low";
  // Fields used when action === "create"
  newProductName: string;
  newColor: string;
  newColorHex: string;
  newSize: TeeSize;
  newSellingPrice: number;
  newCategory: string;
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
  const [defaultSellingPrice, setDefaultSellingPrice] = useState("1499");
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
    const sellPrice = Math.max(1, Number(defaultSellingPrice) || 1499);
    return items.map((item) => {
      const attrs = item.parsedProductName
        ? {
            parsedProductName: item.parsedProductName,
            parsedColor: item.parsedColor || "Jet Black",
            parsedColorHex: item.parsedColorHex || guessColorHex(item.parsedColor),
            parsedSize: item.parsedSize || ("L" as TeeSize),
          }
        : parseItemAttributes(item.itemName);

      const match = matchBillItemToVariant(item.itemName, products);
      const isOversized = attrs.parsedProductName
        .toLowerCase()
        .includes("oversized");

      return {
        ...item,
        ...attrs,
        selected: true,
        // If no existing store product matches, automatically offer Create New Product!
        action: match ? "existing" : "create",
        productId: match?.productId || "",
        variantId: match?.variantId || "",
        matchConfidence: match?.confidence,
        newProductName: attrs.parsedProductName,
        newColor: attrs.parsedColor,
        newColorHex: attrs.parsedColorHex,
        newSize: attrs.parsedSize,
        newSellingPrice: sellPrice,
        newCategory: isOversized ? "oversized" : "t-shirts",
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
            if (
              !itemName &&
              (key.includes("item") ||
                key.includes("product") ||
                key.includes("desc") ||
                key.includes("particular"))
            ) {
              itemName = valStr;
            } else if (!hsn && key.includes("hsn")) {
              hsn = valStr;
            } else if (!qty && (key.includes("qty") || key.includes("quantity"))) {
              qty = Math.round(num) || 0;
            } else if (rate === undefined && key.includes("rate")) {
              rate = Number.isFinite(num) ? num : undefined;
            } else if (taxable === undefined && key.includes("taxable")) {
              taxable = Number.isFinite(num) ? num : undefined;
            } else if (
              gstPercent === undefined &&
              key.includes("gst") &&
              !key.includes("igst")
            ) {
              gstPercent = Number.isFinite(num) ? num : undefined;
            } else if (igst === undefined && (key.includes("igst") || key.includes("tax"))) {
              igst = Number.isFinite(num) ? num : undefined;
            } else if (amount === undefined && (key.includes("amount") || key.includes("total"))) {
              amount = Number.isFinite(num) ? num : undefined;
            }
          }

          if (itemName && qty > 0) {
            const attrs = parseItemAttributes(itemName);
            parsed.push({
              id: `xls-row-${idx}-${Date.now()}`,
              rowNo: idx + 1,
              itemName,
              ...attrs,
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
        itemName: "New T-Shirt — Black / L",
        qty: 10,
        selected: true,
        action: "create",
        productId: "",
        variantId: "",
        newProductName: "New T-Shirt",
        newColor: "Black",
        newColorHex: "#141414",
        newSize: "L",
        newSellingPrice: Math.max(1, Number(defaultSellingPrice) || 1499),
        newCategory: "t-shirts",
      },
    ]);
  }

  function removeRow(id: string) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  function applyDefaultPriceToAllNew(priceStr: string) {
    setDefaultSellingPrice(priceStr);
    const num = Number(priceStr);
    if (!Number.isFinite(num) || num <= 0) return;
    setRows((prev) =>
      prev.map((r) => (r.action === "create" ? { ...r, newSellingPrice: num } : r))
    );
  }

  const readyRows = rows.filter((r) => {
    if (!r.selected || r.qty <= 0) return false;
    if (r.action === "existing") return Boolean(r.productId && r.variantId);
    return Boolean(r.newProductName.trim() && r.newColor.trim() && r.newSize);
  });
  const createRowsCount = readyRows.filter((r) => r.action === "create").length;
  const uniqueNewProductNames = Array.from(
    new Set(
      readyRows
        .filter((r) => r.action === "create")
        .map((r) => r.newProductName.trim().toUpperCase())
    )
  );
  const totalUnitsToAdd = readyRows.reduce((s, r) => s + r.qty, 0);
  const totalBillAmount = readyRows.reduce((s, r) => s + (r.amount || 0), 0);

  async function handleApplyInventory() {
    if (readyRows.length === 0) {
      setError("Select at least one valid row to import.");
      return;
    }

    setApplying(true);
    setError("");
    try {
      const reasonText =
        invoiceRef.trim() || `Purchase Bill Import (${fileName || "Manual"})`;

      // Clone existing products
      const productMap = new Map<string, Product>(
        products.map((p) => [
          p.id,
          { ...p, variants: p.variants.map((v) => ({ ...v })) },
        ])
      );
      const touchedProductIds = new Set<string>();
      const newlyCreatedProducts: Product[] = [];

      // 1. Handle rows mapped to EXISTING store variants
      for (const row of readyRows.filter((r) => r.action === "existing")) {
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

      // 2. Group rows marked "create" by Product Name → create ONE multi-colour/multi-size Product per unique name!
      const createGroups = new Map<string, MappedBillRow[]>();
      for (const row of readyRows.filter((r) => r.action === "create")) {
        const key = row.newProductName.trim().toUpperCase();
        const list = createGroups.get(key) || [];
        list.push(row);
        createGroups.set(key, list);
      }

      let idxOffset = 0;
      for (const [upperName, groupRows] of createGroups.entries()) {
        idxOffset += 1;
        const first = groupRows[0];
        const baseSlug = upperName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        const slug = baseSlug || `product-${Date.now()}-${idxOffset}`;
        const skuBase = `WB-${slug.slice(0, 4).toUpperCase()}`;
        const sellPrice = Math.max(1, first.newSellingPrice || 1499);

        // Unique colors & sizes from the bill rows in this group
        const colorMap = new Map<string, { name: string; hex: string }>();
        const sizeSet = new Set<TeeSize>();
        const qtyByColorSize = new Map<string, number>();

        for (const r of groupRows) {
          const cName = r.newColor.trim() || "Jet Black";
          const cKey = cName.toLowerCase();
          if (!colorMap.has(cKey)) {
            colorMap.set(cKey, {
              name: cName,
              hex: r.newColorHex || guessColorHex(cName),
            });
          }
          sizeSet.add(r.newSize);
          const pairKey = `${cKey}__${r.newSize}`;
          qtyByColorSize.set(pairKey, (qtyByColorSize.get(pairKey) || 0) + r.qty);
        }

        const colors = Array.from(colorMap.values());
        const sizes = ALL_SIZES.filter((s) => sizeSet.has(s));

        const variants: ProductVariant[] = colors.flatMap((c) => {
          const cc =
            c.name
              .replace(/[^a-zA-Z0-9]/g, "")
              .slice(0, 3)
              .toUpperCase() || "CLR";
          return sizes.map((sz) => {
            const qty = qtyByColorSize.get(`${c.name.toLowerCase()}__${sz}`) || 0;
            return {
              id: `${skuBase}-${cc}-${sz}-${Date.now().toString().slice(-3)}`.toLowerCase(),
              size: sz,
              color: c.name,
              colorHex: c.hex,
              sku: `${skuBase}-${cc}-${sz}`,
              price: sellPrice,
              compareAtPrice: Math.round(sellPrice * 1.25),
              inventory: qty,
            };
          });
        });

        const newProd: Product = {
          id: `wb-${Date.now()}-${idxOffset}`,
          slug,
          name: upperName,
          subtitle: upperName.includes("240")
            ? "240 GSM HEAVYWEIGHT"
            : upperName.includes("260")
            ? "260 GSM HEAVYWEIGHT"
            : "HEAVYWEIGHT COTTON",
          shortDescription: `${upperName} — 100% combed cotton apparel.`,
          description: `WildBeaver ${upperName} crafted from heavyweight 100% combed cotton.`,
          category: first.newCategory || "t-shirts",
          collections: ["new-arrivals"],
          price: sellPrice,
          compareAtPrice: Math.round(sellPrice * 1.25),
          images: ["/images/products/untamed-black.jpg"],
          sizes,
          colors,
          variants,
          fabric: "100% Combed Cotton · 240 GSM",
          fit: first.newCategory === "oversized" ? "Oversized Drop-Shoulder Fit" : "Relaxed Boxy Fit",
          careInstructions: ["Machine wash cold inside-out", "Line dry in shade"],
          featured: true,
          bestSeller: false,
          rating: 5.0,
          reviewCount: 0,
          createdAt: new Date().toISOString(),
        };

        await saveProduct(newProd);
        newlyCreatedProducts.push(newProd);

        // Log each stocked variant in Inventory Movements ledger
        for (const v of variants) {
          if (v.inventory <= 0) continue;
          await adminAdjustInventoryClient({
            productId: newProd.id,
            productName: newProd.name,
            variantId: v.id,
            sku: v.sku,
            size: v.size,
            previousAvailable: 0,
            quantityDelta: v.inventory,
            type: "restock",
            reason: `${reasonText} · Created new product`,
            actorUid: adminUid,
          });
        }
      }

      // Persist all touched existing products
      for (const pid of touchedProductIds) {
        const updated = productMap.get(pid);
        if (updated) {
          await saveProduct(updated);
        }
      }

      const nextProducts = [
        ...newlyCreatedProducts,
        ...products.map((p) => productMap.get(p.id) || p),
      ];

      const parts: string[] = [];
      if (newlyCreatedProducts.length > 0) {
        parts.push(
          `Created ${newlyCreatedProducts.length} new product${
            newlyCreatedProducts.length === 1 ? "" : "s"
          }`
        );
      }
      parts.push(`added +${totalUnitsToAdd} units across ${readyRows.length} rows`);

      await onApplied(nextProducts, `${parts.join(" & ")} from purchase bill!`);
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
      <div className="relative w-full max-w-[1160px] max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 bg-neutral-50 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#211A16] flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#A98B5E]" />
              Import Inventory from Purchase Bill (PDF / Excel)
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Auto-detects Item, Colour, Size, HSN &amp; Qty — restock existing products or auto-create new ones in 1 click.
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
          <div className="rounded-xl border-2 border-dashed border-[#D8CFC4] bg-[#FAF8F5] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white border border-[#E5DDD3] flex items-center justify-center shrink-0">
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

            <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#211A16] text-white text-xs font-medium hover:bg-neutral-800 cursor-pointer shrink-0">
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

          {error && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Bill Reference + Default Selling Price for New Products */}
          {(rows.length > 0 || fileName) && (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                  Bill Reference / Audit Reason
                </label>
                <input
                  value={invoiceRef}
                  onChange={(e) => setInvoiceRef(e.target.value)}
                  placeholder="e.g. Purchase Bill #INV-2026-042"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-neutral-600 mb-1">
                  Selling Price for New Products (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  value={defaultSellingPrice}
                  onChange={(e) => applyDefaultPriceToAllNew(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs font-semibold"
                />
              </div>

              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="button"
                  onClick={addManualRow}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              </div>
            </div>
          )}

          {/* Auto-Create Summary Banner */}
          {uniqueNewProductNames.length > 0 && (
            <div className="rounded-xl bg-emerald-50/80 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <strong>
                  {uniqueNewProductNames.length} new product
                  {uniqueNewProductNames.length === 1 ? "" : "s"}
                </strong>{" "}
                will be auto-created from {createRowsCount} bill row
                {createRowsCount === 1 ? "" : "s"} (grouping matching product names with all their Colours &amp; Sizes):{" "}
                <span className="font-semibold">
                  {uniqueNewProductNames.join(", ")}
                </span>
                . You can edit their images &amp; descriptions anytime in{" "}
                <strong>Products &amp; Inventory</strong>.
              </div>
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
                      <th className="px-3 py-2.5 min-w-[230px]">
                        Bill Item · Colour &amp; Size
                      </th>
                      <th className="px-3 py-2.5 min-w-[300px]">
                        Action / Store Product Mapping
                      </th>
                      <th className="px-3 py-2.5 w-20 text-center">Qty (+)</th>
                      <th className="px-3 py-2.5 text-right">Bill Rate</th>
                      <th className="px-2 py-2.5 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rows.map((row) => {
                      const selectedOpt =
                        row.action === "existing"
                          ? allVariantOptions.find(
                              (o) =>
                                o.productId === row.productId &&
                                o.variantId === row.variantId
                            )
                          : null;

                      return (
                        <tr
                          key={row.id}
                          className={
                            row.selected ? "bg-white" : "bg-neutral-50/70 opacity-60"
                          }
                        >
                          <td className="px-3 py-3 align-top">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={(e) =>
                                updateRow(row.id, { selected: e.target.checked })
                              }
                              className="w-4 h-4 mt-0.5 accent-[#211A16] cursor-pointer"
                            />
                          </td>

                          {/* Full Bill Item + Colour & Size Badges */}
                          <td className="px-3 py-3 align-top">
                            <p className="font-semibold text-[#211A16] leading-snug">
                              {row.itemName}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-neutral-100 border border-neutral-200 text-[10.5px] font-medium text-[#211A16]">
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-neutral-300"
                                  style={{ backgroundColor: row.newColorHex }}
                                />
                                {row.newColor}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[#211A16] text-white text-[10px] font-semibold">
                                Size {row.newSize}
                              </span>
                              {row.hsn && (
                                <span className="text-[10px] text-neutral-500">
                                  HSN: {row.hsn}
                                </span>
                              )}
                              {row.gstPercent !== undefined && (
                                <span className="text-[10px] text-neutral-500">
                                  GST: {row.gstPercent}%
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Mapping Dropdown OR Create New Product Fields */}
                          <td className="px-3 py-3 align-top space-y-2">
                            <select
                              value={
                                row.action === "create"
                                  ? "__CREATE_NEW__"
                                  : row.productId && row.variantId
                                  ? `${row.productId}::${row.variantId}`
                                  : ""
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val === "__CREATE_NEW__") {
                                  updateRow(row.id, {
                                    action: "create",
                                    productId: "",
                                    variantId: "",
                                  });
                                  return;
                                }
                                if (!val) {
                                  updateRow(row.id, {
                                    action: "existing",
                                    productId: "",
                                    variantId: "",
                                  });
                                  return;
                                }
                                const [pid, vid] = val.split("::");
                                updateRow(row.id, {
                                  action: "existing",
                                  productId: pid,
                                  variantId: vid,
                                });
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                                row.action === "create"
                                  ? "border-emerald-400 bg-emerald-50/70 text-emerald-900"
                                  : "border-neutral-300 bg-white text-[#211A16]"
                              }`}
                            >
                              <option value="__CREATE_NEW__">
                                + Create New Product ({row.newProductName} · {row.newColor} / {row.newSize})
                              </option>
                              {allVariantOptions.length > 0 && (
                                <optgroup label="Or Map to Existing Store Product">
                                  {allVariantOptions.map((opt) => (
                                    <option key={opt.key} value={opt.key}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </optgroup>
                              )}
                            </select>

                            {row.action === "create" ? (
                              <div className="grid grid-cols-12 gap-1.5">
                                <input
                                  value={row.newProductName}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      newProductName: e.target.value,
                                    })
                                  }
                                  placeholder="Product name"
                                  title="Product Name (rows with the same name combine into 1 product)"
                                  className="col-span-5 px-2 py-1 border border-neutral-300 rounded text-[11px] bg-white"
                                />
                                <input
                                  value={row.newColor}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      newColor: e.target.value,
                                      newColorHex: guessColorHex(e.target.value),
                                    })
                                  }
                                  placeholder="Colour"
                                  title="Colour"
                                  className="col-span-3 px-2 py-1 border border-neutral-300 rounded text-[11px] bg-white"
                                />
                                <select
                                  value={row.newSize}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      newSize: e.target.value as TeeSize,
                                    })
                                  }
                                  title="Size"
                                  className="col-span-2 px-1.5 py-1 border border-neutral-300 rounded text-[11px] bg-white font-semibold"
                                >
                                  {ALL_SIZES.map((sz) => (
                                    <option key={sz} value={sz}>
                                      {sz}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min={1}
                                  value={row.newSellingPrice}
                                  onChange={(e) =>
                                    updateRow(row.id, {
                                      newSellingPrice: Math.max(
                                        1,
                                        Number(e.target.value) || 0
                                      ),
                                    })
                                  }
                                  title="Selling Price (₹)"
                                  placeholder="₹"
                                  className="col-span-2 px-1.5 py-1 border border-neutral-300 rounded text-[11px] bg-white text-right"
                                />
                              </div>
                            ) : (
                              selectedOpt && (
                                <p className="text-[11px] text-neutral-600 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  Stock: {selectedOpt.variant.inventory} →{" "}
                                  <strong className="text-emerald-700">
                                    {selectedOpt.variant.inventory + row.qty}
                                  </strong>
                                </p>
                              )
                            )}
                          </td>

                          <td className="px-3 py-3 align-top">
                            <input
                              type="number"
                              min={1}
                              value={row.qty}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  qty: Math.max(
                                    1,
                                    Math.trunc(Number(e.target.value) || 0)
                                  ),
                                })
                              }
                              className="w-16 px-2 py-1.5 border border-neutral-300 rounded-lg text-center font-semibold text-emerald-700"
                            />
                          </td>

                          <td className="px-3 py-3 align-top text-right whitespace-nowrap text-neutral-600">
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

                          <td className="px-2 py-3 align-top">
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

          {/* Collapsible Raw PDF Text */}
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
            Ready:{" "}
            {uniqueNewProductNames.length > 0 && (
              <>
                <strong className="text-emerald-700">
                  {uniqueNewProductNames.length} new product
                  {uniqueNewProductNames.length === 1 ? "" : "s"}
                </strong>
                {" · "}
              </>
            )}
            <strong className="text-[#211A16]">{readyRows.length}</strong> variant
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
                  Importing &amp; Creating...
                </>
              ) : (
                <>
                  <PackagePlus className="w-3.5 h-3.5 text-[#A98B5E]" />
                  {uniqueNewProductNames.length > 0
                    ? `Create & Add +${totalUnitsToAdd} Units`
                    : `Add +${totalUnitsToAdd} Units to Inventory`}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
