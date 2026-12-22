export type WhatsAppPricingCategory =
  | "MARKETING"
  | "UTILITY"
  | "AUTHENTICATION"
  | "AUTHENTICATION_INTERNATIONAL"
  | "SERVICE"
  | "REFERRAL_CONVERSION"
  | "UNKNOWN";

/**
 * Meta WhatsApp Cloud API India (+91) per-delivered-message base rates (INR, excl. 18% GST).
 */
export const META_INDIA_BASE_RATES_INR: Record<WhatsAppPricingCategory, number> = {
  MARKETING: 0.8631,
  UTILITY: 0.115,
  AUTHENTICATION: 0.115,
  AUTHENTICATION_INTERNATIONAL: 2.3,
  SERVICE: 0,
  REFERRAL_CONVERSION: 0,
  UNKNOWN: 0,
};

export const META_GST_RATE = 0.18;

export function normalizePricingCategory(raw?: string | null): WhatsAppPricingCategory {
  const upper = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  if (upper === "MARKETING") return "MARKETING";
  if (upper === "UTILITY") return "UTILITY";
  if (upper === "AUTHENTICATION") return "AUTHENTICATION";
  if (upper === "AUTHENTICATION_INTERNATIONAL") return "AUTHENTICATION_INTERNATIONAL";
  if (upper === "SERVICE") return "SERVICE";
  if (upper === "REFERRAL_CONVERSION") return "REFERRAL_CONVERSION";
  return "UNKNOWN";
}

export function estimateIndiaMessageCost(
  categoryRaw?: string | null,
  billable?: boolean
): {
  category: WhatsAppPricingCategory;
  baseCostInr: number;
  gstInr: number;
  totalCostInr: number;
} {
  const category = normalizePricingCategory(categoryRaw);
  if (billable === false) {
    return { category, baseCostInr: 0, gstInr: 0, totalCostInr: 0 };
  }
  const baseCostInr = META_INDIA_BASE_RATES_INR[category] ?? 0;
  const gstInr = Number((baseCostInr * META_GST_RATE).toFixed(4));
  const totalCostInr = Number((baseCostInr + gstInr).toFixed(4));
  return { category, baseCostInr, gstInr, totalCostInr };
}

export interface WhatsAppWalletSettings {
  openingBalanceInr: number;
  syncedAt: string | null;
  lowBalanceThresholdInr: number;
  includeGstInDeduction: boolean;
  lastBillingError: {
    code: number;
    title: string;
    message: string;
    at: string;
  } | null;
  updatedBy?: string;
  updatedAt?: string;
}

export const DEFAULT_WALLET_SETTINGS: WhatsAppWalletSettings = {
  openingBalanceInr: 0,
  syncedAt: null,
  lowBalanceThresholdInr: 100,
  includeGstInDeduction: true,
  lastBillingError: null,
};
