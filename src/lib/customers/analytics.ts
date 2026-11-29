import type { Order, PaymentRecord, UserProfile } from "@/types/ecommerce";

/** Normalize phone number into E.164 international format (e.g., +919876543210) */
export function normalizePhoneNumber(
  countryCode: string,
  rawNumber: string
): string {
  const ccDigits = countryCode.replace(/\D/g, "") || "91";
  const numDigits = rawNumber.replace(/\D/g, "").replace(/^0+/, "");
  if (!numDigits) return "";
  if (numDigits.startsWith(ccDigits) && numDigits.length > 10) {
    return `+${numDigits}`;
  }
  return `+${ccDigits}${numDigits}`;
}

export function isValidEmail(email: string): boolean {
  if (!email.trim()) return true; // email is optional
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhoneDigits(rawNumber: string): boolean {
  const digits = rawNumber.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export interface CustomerPurchaseAnalytics {
  totalOrders: number;
  totalPurchaseAmount: number;
  totalPaidAmount: number;
  totalPendingAmount: number;
  refundAmount: number;
  averageOrderValue: number;
  completedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  firstPurchaseDate?: string;
  mostRecentPurchaseDate?: string;
  totalQuantityPurchased: number;
  isRepeatCustomer: boolean;
  topProducts: {
    productId: string;
    name: string;
    quantity: number;
    totalSpent: number;
  }[];
  monthlySummary: {
    month: string;
    orders: number;
    spent: number;
  }[];
  timeline: {
    date: string;
    title: string;
    detail: string;
  }[];
}

export function computeCustomerAnalytics(
  customer: UserProfile,
  orders: Order[],
  payments: PaymentRecord[]
): CustomerPurchaseAnalytics {
  const sortedOrders = [...orders].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  let totalPurchaseAmount = 0;
  let totalPaidAmount = 0;
  let totalPendingAmount = 0;
  let refundAmount = 0;
  let completedOrders = 0;
  let pendingOrders = 0;
  let cancelledOrders = 0;
  let returnedOrders = 0;
  let totalQuantityPurchased = 0;

  const productMap = new Map<
    string,
    { productId: string; name: string; quantity: number; totalSpent: number }
  >();
  const monthMap = new Map<string, { month: string; orders: number; spent: number }>();

  for (const order of sortedOrders) {
    totalPurchaseAmount += order.total;
    const paid =
      order.amountPaid ??
      (order.paymentStatus === "paid" || order.paymentStatus === "successful"
        ? order.total
        : 0);
    const refunded = order.refundAmount ?? (order.status === "refunded" ? order.total : 0);
    totalPaidAmount += paid;
    refundAmount += refunded;
    if (order.status !== "cancelled" && order.status !== "refunded") {
      totalPendingAmount += Math.max(0, order.total - paid);
    }

    if (order.status === "delivered") completedOrders += 1;
    else if (order.status === "cancelled") cancelledOrders += 1;
    else if (
      order.status === "returned" ||
      order.status === "return_requested" ||
      order.status === "refunded"
    ) {
      returnedOrders += 1;
    } else {
      pendingOrders += 1;
    }

    const monthKey = order.createdAt.slice(0, 7); // YYYY-MM
    const mEntry = monthMap.get(monthKey) || { month: monthKey, orders: 0, spent: 0 };
    mEntry.orders += 1;
    mEntry.spent += order.total;
    monthMap.set(monthKey, mEntry);

    for (const item of order.items) {
      totalQuantityPurchased += item.quantity;
      const existing = productMap.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        quantity: 0,
        totalSpent: 0,
      };
      existing.quantity += item.quantity;
      existing.totalSpent += item.price * item.quantity;
      productMap.set(item.productId, existing);
    }
  }

  const timeline: { date: string; title: string; detail: string }[] = [
    {
      date: customer.createdAt,
      title: "Account Registered",
      detail: customer.phone
        ? `Verified WhatsApp ${customer.phone}`
        : customer.email || "Customer joined",
    },
  ];

  sortedOrders.forEach((o, idx) => {
    timeline.push({
      date: o.createdAt,
      title: idx === 0 ? `First Order Placed (${o.orderNumber})` : `Order Placed (${o.orderNumber})`,
      detail: `${o.items.length} item(s) · ₹${o.total.toLocaleString("en-IN")} · ${o.status.toUpperCase()}`,
    });
    for (const hist of o.statusHistory || []) {
      timeline.push({
        date: hist.changedAt,
        title: `Order ${o.orderNumber} → ${hist.newStatus.replace(/_/g, " ").toUpperCase()}`,
        detail: hist.remarks || `Updated by ${hist.changedBy}`,
      });
    }
  });

  payments.forEach((p) => {
    timeline.push({
      date: p.paymentDate || p.createdAt,
      title: `Payment ${p.paymentStatus.toUpperCase()} (${p.transactionId})`,
      detail: `₹${p.amount.toLocaleString("en-IN")} via ${p.paymentGateway}`,
    });
  });

  if (customer.accountStatus === "blocked" && customer.blockedAt) {
    timeline.push({
      date: customer.blockedAt,
      title: "Account Blocked",
      detail: customer.blockedReason || "Blocked by admin",
    });
  }

  timeline.sort((a, b) => b.date.localeCompare(a.date));

  const validOrdersCount = sortedOrders.length;
  return {
    totalOrders: validOrdersCount,
    totalPurchaseAmount,
    totalPaidAmount,
    totalPendingAmount,
    refundAmount,
    averageOrderValue:
      validOrdersCount > 0 ? Math.round(totalPurchaseAmount / validOrdersCount) : 0,
    completedOrders,
    pendingOrders,
    cancelledOrders,
    returnedOrders,
    firstPurchaseDate: sortedOrders[0]?.createdAt,
    mostRecentPurchaseDate: sortedOrders[sortedOrders.length - 1]?.createdAt,
    totalQuantityPurchased,
    isRepeatCustomer: validOrdersCount >= 2,
    topProducts: Array.from(productMap.values()).sort(
      (a, b) => b.quantity - a.quantity
    ),
    monthlySummary: Array.from(monthMap.values()).sort((a, b) =>
      b.month.localeCompare(a.month)
    ),
    timeline,
  };
}
