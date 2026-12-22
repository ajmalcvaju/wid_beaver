import type { Product, ProductVariant, TeeSize } from "@/types/ecommerce";

export interface ParsedPurchaseBillItem {
  id: string;
  rowNo?: number;
  itemName: string;
  parsedProductName?: string;
  parsedColor?: string;
  parsedColorHex?: string;
  parsedSize?: TeeSize;
  hsn?: string;
  qty: number;
  rate?: number;
  taxable?: number;
  gstPercent?: number;
  igst?: number;
  amount?: number;
}

const COLOR_HEX_MAP: Record<string, string> = {
  black: "#141414",
  "jet black": "#141414",
  white: "#F5F5F5",
  "off white": "#F3EFE6",
  ivory: "#F8F5F0",
  cream: "#EFE6D5",
  beige: "#D8C7B2",
  sand: "#D4C2A8",
  brown: "#6B4423",
  coffee: "#4B3621",
  chocolate: "#3D2314",
  grey: "#7A7A7A",
  gray: "#7A7A7A",
  charcoal: "#333333",
  "melange": "#9E9E9E",
  pink: "#E6A4B4",
  "baby pink": "#F4C2C2",
  lavender: "#B6A6CA",
  purple: "#5B3A70",
  red: "#B91C1C",
  maroon: "#6B1D2F",
  wine: "#5C1A28",
  rust: "#A44A2C",
  orange: "#D97706",
  yellow: "#EAB308",
  mustard: "#C68B2C",
  green: "#2D5A3D",
  olive: "#556B2F",
  sage: "#879B86",
  mint: "#98D8C8",
  teal: "#1F6F78",
  blue: "#2563EB",
  "royal blue": "#1E40AF",
  "sky blue": "#7DD3FC",
  navy: "#1B2A4A",
  "navy blue": "#1B2A4A",
  denim: "#3B5998",
};

export function guessColorHex(colorName?: string): string {
  if (!colorName) return "#141414";
  const low = colorName.trim().toLowerCase();
  if (COLOR_HEX_MAP[low]) return COLOR_HEX_MAP[low];
  for (const [k, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (low.includes(k)) return hex;
  }
  return "#141414";
}

const VALID_SIZES = new Set<TeeSize>(["S", "M", "L", "XL", "XXL"]);

/**
 * Splits supplier item descriptions like:
 *   "Oversized RN Fresh 240 GSM — Black / XL (Printed)"
 * into { parsedProductName: "Oversized RN Fresh 240 GSM", parsedColor: "Black", parsedSize: "XL" }.
 */
export function parseItemAttributes(itemName: string): {
  parsedProductName: string;
  parsedColor: string;
  parsedColorHex: string;
  parsedSize: TeeSize;
} {
  let base = itemName.trim();
  let color = "Jet Black";
  let size: TeeSize = "L";

  // Pattern 1: "<Product> — <Color> / <Size> ..." (em-dash, en-dash, or hyphen)
  const dashSlashMatch = base.match(
    /^(.+?)\s*[—–\-]\s*([A-Za-z][A-Za-z\s]{1,25}?)\s*\/\s*(XXL|XL|S|M|L)\b/i
  );
  if (dashSlashMatch) {
    base = dashSlashMatch[1].trim();
    color = dashSlashMatch[2].trim();
    const sz = dashSlashMatch[3].toUpperCase() as TeeSize;
    if (VALID_SIZES.has(sz)) size = sz;
    return {
      parsedProductName: base,
      parsedColor: color,
      parsedColorHex: guessColorHex(color),
      parsedSize: size,
    };
  }

  // Pattern 2: "<Color> / <Size>" anywhere in the string
  const slashMatch = base.match(
    /([A-Za-z][A-Za-z\s]{1,22}?)\s*\/\s*(XXL|XL|S|M|L)\b/i
  );
  if (slashMatch) {
    color = slashMatch[1].trim();
    const sz = slashMatch[2].toUpperCase() as TeeSize;
    if (VALID_SIZES.has(sz)) size = sz;
    base = base
      .replace(slashMatch[0], "")
      .replace(/[—–\-(\s]+$/g, "")
      .trim();
    return {
      parsedProductName: base || itemName.trim(),
      parsedColor: color,
      parsedColorHex: guessColorHex(color),
      parsedSize: size,
    };
  }

  // Fallback: detect size token & known color keyword
  for (const sz of ["XXL", "XL", "S", "M", "L"] as TeeSize[]) {
    const rx = new RegExp(`(?:^|[\\s\\-_/(\\[,])${sz}(?:$|[\\s\\-_/)\\],])`, "i");
    if (rx.test(base)) {
      size = sz;
      break;
    }
  }
  const lower = base.toLowerCase();
  for (const k of Object.keys(COLOR_HEX_MAP)) {
    if (lower.includes(k)) {
      color = k
        .split(" ")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      break;
    }
  }

  return {
    parsedProductName: base,
    parsedColor: color,
    parsedColorHex: guessColorHex(color),
    parsedSize: size,
  };
}

export interface ParsedPurchaseBillResult {
  invoiceNumber?: string;
  invoiceDate?: string;
  items: ParsedPurchaseBillItem[];
  rawText: string;
}

function cleanNumber(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[₹,\s%]/g, "").replace(/[^\d.-]/g, "");
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Extracts line items from standard Indian GST Purchase Bill PDF text:
 *   # | Item | HSN/SAC | Qty | Rate | Taxable | GST % | IGST | Amount
 * Handles multi-line item descriptions and both single-space and multi-space PDF text layouts.
 */
export function parsePurchaseBillText(rawText: string): ParsedPurchaseBillResult {
  const text = rawText.replace(/\r/g, "\n");
  const lines = text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  // Extract optional Invoice Number & Date
  const invMatch = text.match(
    /(?:Invoice\s*(?:No\.?|Number|#)|Bill\s*No\.?)\s*[:\-]?\s*([A-Z0-9\/\-_]{3,28})/i
  );
  const dateMatch = text.match(
    /(?:Invoice\s*Date|Bill\s*Date|Date)\s*[:\-]?\s*(\d{1,2}[\/\-\s][A-Za-z0-9]{2,9}[\/\-\s]\d{2,4})/i
  );

  const items: ParsedPurchaseBillItem[] = [];

  // Pattern A: Full GST row containing HSN (4-8 digits), Qty (with optional unit like PCS/NOS/UNT), Rate, Taxable, GST%, IGST, Amount
  // Example: "1 Untamed Black Tee - L 61091000 25 PCS 450.00 11250.00 5% 562.50 11812.50"
  const fullRowRegex =
    /^(\d{1,3})\s+(.+?)\s+(\d{4,8})\s+(\d+(?:\.\d+)?)\s*(?:PCS|NOS|NO|QTY|UNT|UNIT|UNITS|EA|SET|BOX|DZ)?\s+([\d,]+(?:\.\d{1,2})?)\s+([\d,]+(?:\.\d{1,2})?)\s+(\d{1,2}(?:\.\d{1,2})?)\s*%?\s+([\d,]+(?:\.\d{1,2})?)\s+([\d,]+(?:\.\d{1,2})?)$/i;

  // Pattern B: Shorter row without explicit Taxable/IGST split: "# Item HSN Qty Rate Amount"
  const compactHsnRowRegex =
    /^(\d{1,3})\s+(.+?)\s+(\d{4,8})\s+(\d+(?:\.\d+)?)\s*(?:PCS|NOS|NO|QTY|UNT|UNIT|UNITS|EA)?\s+([\d,]+(?:\.\d{1,2})?)\s+([\d,]+(?:\.\d{1,2})?)$/i;

  // Pattern C: Fallback when HSN is missing or merged: "# Item Qty Rate ... Amount"
  const genericNumberedRowRegex =
    /^(\d{1,3})\s+([A-Za-z][A-Za-z0-9\s\-\/().,&_]+?)\s+(\d{1,5})\s*(?:PCS|NOS|NO|QTY|UNT|UNIT|UNITS)?\s+([\d,]+(?:\.\d{1,2})?)(?:\s+[\d,%.]+)*\s+([\d,]+(?:\.\d{1,2})?)$/i;

  // Locate header line if present so we skip seller/buyer address headers above the table
  let startIdx = 0;
  for (let i = 0; i < lines.length; i++) {
    const lower = lines[i].toLowerCase();
    if (
      (lower.includes("item") || lower.includes("description") || lower.includes("particular")) &&
      (lower.includes("qty") || lower.includes("hsn") || lower.includes("rate"))
    ) {
      startIdx = i + 1;
      break;
    }
  }

  // Stop before totals/footer section
  const isFooterLine = (line: string) =>
    /^(sub\s*total|total\s+amount|grand\s+total|taxable\s+amount|round\s*off|amount\s+in\s+words|bank\s+details|terms\s*&?\s*conditions|authorized\s+signatory)/i.test(
      line
    );

  // Some PDFs split one table row across 2–3 consecutive lines; join continuation lines
  const candidateLines: string[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    if (isFooterLine(line)) break;
    if (/^\d{1,3}\s+/.test(line)) {
      candidateLines.push(line);
    } else if (
      candidateLines.length > 0 &&
      !/^(page\s+\d|gstin|state\s+code|place\s+of\s+supply)/i.test(line)
    ) {
      // Only append if the previous candidate doesn't already parse cleanly as a full row
      const prev = candidateLines[candidateLines.length - 1];
      if (!fullRowRegex.test(prev) && !compactHsnRowRegex.test(prev)) {
        candidateLines[candidateLines.length - 1] = `${prev} ${line}`;
      }
    }
  }

  const linesToScan = candidateLines.length > 0 ? candidateLines : lines.slice(startIdx);

  linesToScan.forEach((line, idx) => {
    if (isFooterLine(line)) return;

    const mFull = line.match(fullRowRegex);
    if (mFull) {
      const qty = Math.max(1, Math.round(Number(mFull[4]) || 0));
      const itemName = mFull[2].trim();
      const attrs = parseItemAttributes(itemName);
      items.push({
        id: `bill-row-${idx}-${Date.now()}`,
        rowNo: Number(mFull[1]),
        itemName,
        ...attrs,
        hsn: mFull[3],
        qty,
        rate: cleanNumber(mFull[5]),
        taxable: cleanNumber(mFull[6]),
        gstPercent: cleanNumber(mFull[7]),
        igst: cleanNumber(mFull[8]),
        amount: cleanNumber(mFull[9]),
      });
      return;
    }

    const mCompact = line.match(compactHsnRowRegex);
    if (mCompact) {
      const qty = Math.max(1, Math.round(Number(mCompact[4]) || 0));
      const itemName = mCompact[2].trim();
      const attrs = parseItemAttributes(itemName);
      items.push({
        id: `bill-row-${idx}-${Date.now()}`,
        rowNo: Number(mCompact[1]),
        itemName,
        ...attrs,
        hsn: mCompact[3],
        qty,
        rate: cleanNumber(mCompact[5]),
        amount: cleanNumber(mCompact[6]),
      });
      return;
    }

    const mGeneric = line.match(genericNumberedRowRegex);
    if (mGeneric) {
      const qty = Math.max(1, Math.round(Number(mGeneric[3]) || 0));
      // Avoid matching dates or phone numbers
      if (qty > 0 && qty <= 50000) {
        const itemName = mGeneric[2].trim();
        const attrs = parseItemAttributes(itemName);
        items.push({
          id: `bill-row-${idx}-${Date.now()}`,
          rowNo: Number(mGeneric[1]),
          itemName,
          ...attrs,
          qty,
          rate: cleanNumber(mGeneric[4]),
          amount: cleanNumber(mGeneric[5]),
        });
      }
    }
  });

  return {
    invoiceNumber: invMatch?.[1]?.trim(),
    invoiceDate: dateMatch?.[1]?.trim(),
    items,
    rawText: text.slice(0, 8000),
  };
}

const SIZE_TOKENS: TeeSize[] = ["XXL", "XL", "S", "M", "L"];

/**
 * Fuzzy-matches a purchase bill item description (e.g. "Untamed Jet Black Tee - XL" or "WB-UNTA-JET-L")
 * to the closest Product + Variant in the store catalog.
 */
export function matchBillItemToVariant(
  itemName: string,
  products: Product[]
): { productId: string; variantId: string; confidence: "high" | "medium" | "low" } | null {
  const norm = itemName.toLowerCase().trim();
  if (!norm || products.length === 0) return null;

  // 1. Exact SKU match
  for (const p of products) {
    for (const v of p.variants) {
      if (v.sku && norm.includes(v.sku.toLowerCase())) {
        return { productId: p.id, variantId: v.id, confidence: "high" };
      }
    }
  }

  // Detect size token in item text (word boundary check)
  let detectedSize: TeeSize | null = null;
  for (const sz of SIZE_TOKENS) {
    const rx = new RegExp(`(?:^|[\\s\\-_/(\\[,])${sz}(?:$|[\\s\\-_/)\\],])`, "i");
    if (rx.test(itemName)) {
      detectedSize = sz;
      break;
    }
  }

  let best: {
    productId: string;
    variantId: string;
    score: number;
  } | null = null;

  const words = norm
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  for (const p of products) {
    const pName = p.name.toLowerCase();
    const pWords = pName.split(/\s+/).filter((w) => w.length >= 2);

    let productScore = 0;
    if (norm.includes(pName)) {
      productScore += 50;
    } else {
      for (const pw of pWords) {
        if (words.includes(pw)) productScore += 20;
        else if (norm.includes(pw)) productScore += 12;
      }
    }

    for (const v of p.variants) {
      let score = productScore;
      const colorLow = (v.color || "").toLowerCase();
      if (colorLow) {
        if (norm.includes(colorLow)) {
          score += 25;
        } else {
          for (const cw of colorLow.split(/\s+/)) {
            if (cw.length >= 3 && words.includes(cw)) score += 15;
          }
        }
      }

      if (detectedSize && v.size === detectedSize) {
        score += 20;
      }

      if (!best || score > best.score) {
        best = { productId: p.id, variantId: v.id, score };
      }
    }
  }

  if (!best || best.score < 20) return null;

  return {
    productId: best.productId,
    variantId: best.variantId,
    confidence: best.score >= 55 ? "high" : best.score >= 35 ? "medium" : "low",
  };
}

export function formatVariantOptionLabel(p: Product, v: ProductVariant): string {
  return `${p.name} — ${v.color || "Standard"} / ${v.size} (${v.sku}) [Stock: ${v.inventory}]`;
}
