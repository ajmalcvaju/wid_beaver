"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  LogOut,
  Package,
  Heart,
  Shield,
  User,
  CreditCard,
  MapPin,
  Phone,
  Star,
  BadgeCheck,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { fetchOrders } from "@/lib/firebase/firestore";
import {
  requestWhatsAppOtpClient,
  updateCustomerProfile,
  verifyWhatsAppOtpClient,
} from "@/lib/firebase/customers";
import { fetchCustomerPayments } from "@/lib/firebase/payments";
import { openGstInvoicePrintView } from "@/lib/invoices/gstInvoice";
import {
  requestOrderCancellationClient,
  requestReturnOrExchangeClient,
} from "@/lib/firebase/commerce";
import { formatPrice } from "@/lib/format";
import { isValidEmail, isValidPhoneDigits } from "@/lib/customers/analytics";
import { ProductCard } from "@/components/products/ProductCard";
import { MyReviewsTab } from "@/components/account/MyReviewsTab";
import { WhatsAppAuthCard } from "@/components/account/WhatsAppAuthCard";
import type { Address, Order, PaymentRecord } from "@/types/ecommerce";

type AccountTab =
  | "profile"
  | "orders"
  | "payments"
  | "reviews"
  | "addresses"
  | "change-phone"
  | "wishlist";

export default function AccountPage() {
  const { user, signOut, wishlist, products, updateLocalUser } = useStore();
  const [tab, setTab] = useState<AccountTab>("profile");
  const [orders, setOrders] = useState<Order[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Profile form state
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [country, setCountry] = useState("India");

  // New Address form
  const [newAddrLabel, setNewAddrLabel] = useState("Home");
  const [newAddrLine, setNewAddrLine] = useState("");
  const [newAddrCity, setNewAddrCity] = useState("");
  const [newAddrState, setNewAddrState] = useState("");
  const [newAddrPin, setNewAddrPin] = useState("");

  // Change Mobile Number OTP state
  const [newCountryCode, setNewCountryCode] = useState("+91");
  const [newPhone, setNewPhone] = useState("");
  const [phoneStep, setPhoneStep] = useState<"input" | "otp">("input");
  const [pendingNormalizedPhone, setPendingNormalizedPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phonePreviewOtp, setPhonePreviewOtp] = useState("");

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || "");
    setEmail(user.email || "");
    setGender(user.gender || "");
    setDateOfBirth(user.dateOfBirth || "");
    setAddressLine(user.addressLine || "");
    setCity(user.city || "");
    setStateName(user.state || "");
    setPinCode(user.pinCode || "");
    setCountry(user.country || "India");

    fetchOrders(user.uid).then(setOrders);
    fetchCustomerPayments(user.uid).then(setPayments);
  }, [user]);

  const stats = useMemo(() => {
    const totalSpent = orders.reduce((s, o) => s + o.total, 0);
    const completed = orders.filter((o) => o.status === "delivered").length;
    const pending = orders.filter(
      (o) =>
        o.status !== "delivered" &&
        o.status !== "cancelled" &&
        o.status !== "refunded"
    ).length;
    return { totalOrders: orders.length, totalSpent, completed, pending };
  }, [orders]);

  if (!user) {
    return <WhatsAppAuthCard />;
  }

  const isBlocked = user.accountStatus === "blocked";
  const wishlistedProducts = products.filter((p) => wishlist.includes(p.id));

  const showToast = (msg: string) => {
    setError("");
    setNotice(msg);
    setTimeout(() => setNotice(""), 3500);
  };

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user || isBlocked) return;
    if (email.trim() && !isValidEmail(email)) {
      setError("Please enter a valid email address.");
      return;
    }
    const updated = await updateCustomerProfile({
      ...user,
      displayName: displayName.trim() || user.displayName,
      email: email.trim().toLowerCase(),
      gender,
      dateOfBirth,
      addressLine: addressLine.trim(),
      city: city.trim(),
      state: stateName.trim(),
      pinCode: pinCode.trim(),
      country: country.trim() || "India",
    });
    updateLocalUser(updated);
    showToast("Profile updated successfully.");
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!user || isBlocked || !newAddrLine.trim()) return;
    const nextAddr: Address = {
      id: `addr-${Date.now()}`,
      label: newAddrLabel || "Home",
      fullName: user.displayName,
      phone: user.phone || "",
      email: user.email || "",
      line1: newAddrLine.trim(),
      city: newAddrCity.trim(),
      state: newAddrState.trim(),
      postalCode: newAddrPin.trim(),
      country: "India",
    };
    const updated = await updateCustomerProfile({
      ...user,
      addresses: [...(user.addresses || []), nextAddr],
    });
    updateLocalUser(updated);
    setNewAddrLine("");
    setNewAddrCity("");
    setNewAddrState("");
    setNewAddrPin("");
    showToast("Address saved.");
  }

  async function handleDeleteAddress(id?: string) {
    if (!user || isBlocked || !id) return;
    const updated = await updateCustomerProfile({
      ...user,
      addresses: (user.addresses || []).filter((a) => a.id !== id),
    });
    updateLocalUser(updated);
    showToast("Address removed.");
  }

  async function handleRequestPhoneChange(e: React.FormEvent) {
    e.preventDefault();
    if (!user || isBlocked) return;
    setError("");
    if (!isValidPhoneDigits(newPhone)) {
      setError("Enter a valid mobile number.");
      return;
    }
    try {
      const res = await requestWhatsAppOtpClient({
        mode: "change_phone",
        countryCode: newCountryCode,
        phoneNumber: newPhone,
        currentUid: user.uid,
      });
      setPendingNormalizedPhone(res.normalizedPhone);
      setPhonePreviewOtp(res.previewOtp || "");
      setPhoneOtp("");
      setPhoneStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP.");
    }
  }

  async function handleVerifyPhoneChange(e: React.FormEvent) {
    e.preventDefault();
    if (!user || isBlocked) return;
    setError("");
    try {
      const res = await verifyWhatsAppOtpClient({
        mode: "change_phone",
        normalizedPhone: pendingNormalizedPhone,
        otp: phoneOtp,
        currentUser: user,
      });
      if (res.profile) {
        updateLocalUser(res.profile);
      }
      setPhoneStep("input");
      setNewPhone("");
      setPhoneOtp("");
      setPhonePreviewOtp("");
      showToast(`Verified mobile number updated to ${pendingNormalizedPhone}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP verification failed.");
    }
  }

  return (
    <section className="w-full bg-[#F8F5F0] py-10 lg:py-14">
      <div className="max-w-[1320px] mx-auto px-6 sm:px-10 space-y-8">
        {/* Blocked Account Notice */}
        {isBlocked && (
          <div className="p-4 rounded-[10px] bg-red-50 border border-red-200 text-[13px] text-red-800 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <strong>Your account is currently blocked.</strong>{" "}
              {user.blockedReason && `Reason: ${user.blockedReason}. `}
              You cannot place new orders, submit reviews, or modify your profile. Please contact support@wildbeaver.in.
            </div>
          </div>
        )}

        {/* Top Header */}
        <div className="pb-6 border-b border-[#E5DDD3] flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56]">
              CUSTOMER ACCOUNT
            </p>
            <h1 className="mt-1 font-serif text-[30px] uppercase text-[#211A16] flex items-center gap-2.5 flex-wrap">
              {user.displayName}
              {user.phoneVerified && (
                <span className="inline-flex items-center gap-1 text-[10px] font-sans tracking-[0.1em] uppercase px-2.5 py-1 rounded-full bg-[#EAE3DA] text-[#211A16]">
                  <BadgeCheck className="w-3.5 h-3.5 text-[#A98B5E]" />
                  Verified WhatsApp
                </span>
              )}
            </h1>
            <p className="text-[12.5px] text-[#6B5F56] mt-0.5">
              {user.phone || "No phone"} {user.email ? `· ${user.email}` : ""} · Member since{" "}
              {new Date(user.createdAt).toLocaleDateString("en-IN", {
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {user.role === "admin" && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.14em] uppercase px-5 py-3"
              >
                <Shield className="w-4 h-4" />
                ADMIN DASHBOARD
              </Link>
            )}
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-2 border border-[#D8CFC4] bg-[#FFFFFF] text-[#211A16] text-[11px] tracking-[0.14em] uppercase px-5 py-3 hover:border-[#211A16] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              LOGOUT
            </button>
          </div>
        </div>

        {/* Account Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total Orders", value: String(stats.totalOrders) },
            { label: "Total Spent", value: formatPrice(stats.totalSpent) },
            { label: "Pending Orders", value: String(stats.pending) },
            { label: "Completed Orders", value: String(stats.completed) },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-[10px] bg-[#EAE3DA] border border-[#D8CFC4] p-4"
            >
              <p className="text-[10px] tracking-[0.14em] uppercase text-[#6B5F56]">
                {card.label}
              </p>
              <p className="mt-1.5 font-serif text-[24px] text-[#211A16]">
                {card.value}
              </p>
            </div>
          ))}
        </div>

        {notice && (
          <div className="p-3.5 rounded-[8px] bg-emerald-50 border border-emerald-200 text-[12.5px] text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-[8px] bg-red-50 border border-red-200 text-[12.5px] text-red-700">
            {error}
          </div>
        )}

        {/* Sidebar + Active Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <aside className="lg:col-span-3 space-y-1.5">
            {[
              { id: "profile" as const, label: "My Profile & Email", icon: User },
              { id: "orders" as const, label: `My Orders (${orders.length})`, icon: Package },
              {
                id: "payments" as const,
                label: `Payment History (${payments.length})`,
                icon: CreditCard,
              },
              { id: "reviews" as const, label: "My Reviews", icon: Star },
              { id: "addresses" as const, label: "Saved Addresses", icon: MapPin },
              { id: "change-phone" as const, label: "Change Mobile Number", icon: Phone },
              {
                id: "wishlist" as const,
                label: `Wishlist (${wishlistedProducts.length})`,
                icon: Heart,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError("");
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-[8px] text-[12px] tracking-[0.06em] uppercase font-medium transition-colors cursor-pointer ${
                    tab === item.id
                      ? "bg-[#211A16] text-[#F8F5F0]"
                      : "bg-[#FFFFFF] text-[#211A16] border border-[#E5DDD3] hover:bg-[#EAE3DA]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </aside>

          <div className="lg:col-span-9">
            {/* 1. MY PROFILE & EMAIL */}
            {tab === "profile" && (
              <form
                onSubmit={handleSaveProfile}
                className="rounded-[10px] bg-[#FFFFFF] border border-[#E5DDD3] p-6 space-y-5"
              >
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  MY PROFILE
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Full Name
                    </label>
                    <input
                      required
                      disabled={isBlocked}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Verified Mobile Number
                    </label>
                    <input
                      disabled
                      value={user.phone || "Not linked"}
                      className="w-full px-3.5 py-2.5 bg-[#EAE3DA]/60 border border-[#D8CFC4] text-[13px] text-[#6B5F56]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Email Address (Optional)
                    </label>
                    <input
                      type="email"
                      disabled={isBlocked}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      disabled={isBlocked}
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Gender
                    </label>
                    <select
                      disabled={isBlocked}
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    >
                      <option value="">Prefer not to say</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Street Address
                    </label>
                    <input
                      disabled={isBlocked}
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      City
                    </label>
                    <input
                      disabled={isBlocked}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      State
                    </label>
                    <input
                      disabled={isBlocked}
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      PIN Code
                    </label>
                    <input
                      disabled={isBlocked}
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                      Country
                    </label>
                    <input
                      disabled={isBlocked}
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isBlocked}
                  className="bg-[#211A16] text-[#FFFFFF] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5 cursor-pointer hover:bg-[#342A24] disabled:opacity-50"
                >
                  SAVE PROFILE
                </button>
              </form>
            )}

            {/* 2. MY ORDERS & ORDER DETAILS */}
            {tab === "orders" && (
              <div className="space-y-4">
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  MY ORDERS ({orders.length})
                </h2>
                {orders.length === 0 ? (
                  <p className="text-[13px] text-[#6B5F56]">
                    You haven&apos;t placed any orders yet.{" "}
                    <Link href="/shop" className="underline text-[#211A16]">
                      Shop our collection
                    </Link>
                    .
                  </p>
                ) : (
                  orders.map((order) => {
                    const expanded = expandedOrderId === order.id;
                    return (
                      <div
                        key={order.id}
                        className="rounded-[10px] bg-[#FFFFFF] border border-[#D8CFC4] p-5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <p className="font-serif text-[16px] text-[#211A16]">
                              {order.orderNumber}
                            </p>
                            <p className="text-[12px] text-[#6B5F56]">
                              {new Date(order.createdAt).toLocaleDateString("en-IN")} ·{" "}
                              {order.items.length} item(s) · {formatPrice(order.total)} ·{" "}
                              Payment:{" "}
                              <strong className="uppercase">
                                {order.paymentStatus}
                              </strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="px-3 py-1 bg-[#211A16] text-[#F8F5F0] text-[10px] tracking-[0.14em] uppercase">
                              {order.status.replace(/_/g, " ")}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOrderId(expanded ? null : order.id)
                              }
                              className="text-[11px] uppercase tracking-[0.12em] underline text-[#211A16] cursor-pointer"
                            >
                              {expanded ? "Hide Details" : "Order Details"}
                            </button>
                            <Link
                              href={`/track-order?order=${order.orderNumber}`}
                              className="text-[11px] uppercase tracking-[0.12em] underline text-[#A98B5E]"
                            >
                              Track
                            </Link>
                            <button
                              type="button"
                              onClick={() => openGstInvoicePrintView(order)}
                              className="text-[11px] uppercase tracking-[0.12em] underline text-[#5B4F46] cursor-pointer"
                            >
                              GST Invoice
                            </button>
                            {["pending", "confirmed", "processing", "packed"].includes(
                              order.status
                            ) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const reason = window.prompt(
                                    `Enter reason for cancelling order ${order.orderNumber}:`
                                  );
                                  if (!reason || !reason.trim()) return;
                                  try {
                                    await requestOrderCancellationClient(
                                      order.id,
                                      reason.trim()
                                    );
                                    setOrders((prev) =>
                                      prev.map((o) =>
                                        o.id === order.id
                                          ? { ...o, status: "cancelled" }
                                          : o
                                      )
                                    );
                                    setNotice(`Order ${order.orderNumber} cancelled.`);
                                  } catch (err) {
                                    setError((err as Error).message || "Cancellation failed.");
                                  }
                                }}
                                className="text-[11px] uppercase tracking-[0.12em] underline text-red-700 cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                            {order.status === "delivered" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const wantExchange = window.confirm(
                                    "Click OK for a T-Shirt Size Exchange, or Cancel for a Return/Refund."
                                  );
                                  const exchangeSize = wantExchange
                                    ? ((window.prompt("Preferred replacement size (S, M, L, XL, XXL):", "L") || "L").toUpperCase() as
                                        | "S"
                                        | "M"
                                        | "L"
                                        | "XL"
                                        | "XXL")
                                    : undefined;
                                  const reason = window.prompt(
                                    `Reason for ${wantExchange ? "size exchange" : "return"}:`
                                  );
                                  if (!reason || !reason.trim()) return;
                                  try {
                                    await requestReturnOrExchangeClient({
                                      order,
                                      type: wantExchange ? "exchange" : "return",
                                      reason: reason.trim(),
                                      exchangeSize,
                                    });
                                    setOrders((prev) =>
                                      prev.map((o) =>
                                        o.id === order.id
                                          ? { ...o, status: "return_requested" }
                                          : o
                                      )
                                    );
                                    setNotice(
                                      `${wantExchange ? "Size exchange" : "Return"} request submitted for ${order.orderNumber}.`
                                    );
                                  } catch (err) {
                                    setError((err as Error).message || "Request failed.");
                                  }
                                }}
                                className="text-[11px] uppercase tracking-[0.12em] underline text-[#211A16] cursor-pointer"
                              >
                                Return / Exchange
                              </button>
                            )}
                          </div>
                        </div>

                        {expanded && (
                          <div className="pt-4 border-t border-[#E5DDD3] space-y-3 text-[12.5px]">
                            {order.items.map((i) => (
                              <div
                                key={i.variantId}
                                className="flex items-center justify-between"
                              >
                                <span>
                                  {i.name} (Size {i.size}) × {i.quantity}
                                </span>
                                <span className="font-medium">
                                  {formatPrice(i.price * i.quantity)}
                                </span>
                              </div>
                            ))}
                            <div className="pt-2 border-t border-[#EAE2D8] text-[11.5px] text-[#6B5F56]">
                              <p>
                                Shipping to: {order.shippingAddress.line1},{" "}
                                {order.shippingAddress.city},{" "}
                                {order.shippingAddress.state}{" "}
                                {order.shippingAddress.postalCode}
                              </p>
                              {order.trackingNumber && (
                                <p className="mt-1 text-[#211A16]">
                                  Tracking: <strong>{order.trackingNumber}</strong>{" "}
                                  {order.shippingCarrier && `(${order.shippingCarrier})`}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* 3. PAYMENT HISTORY */}
            {tab === "payments" && (
              <div className="space-y-4">
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  PAYMENT HISTORY
                </h2>
                {payments.length === 0 ? (
                  <p className="text-[13px] text-[#6B5F56]">
                    No payment transactions recorded yet.
                  </p>
                ) : (
                  <div className="rounded-[10px] bg-[#FFFFFF] border border-[#D8CFC4] overflow-x-auto">
                    <table className="w-full text-left text-[12px]">
                      <thead className="bg-[#EAE3DA]/60 border-b border-[#D8CFC4] text-[10.5px] uppercase text-[#6B5F56]">
                        <tr>
                          <th className="px-4 py-3">Transaction ID</th>
                          <th className="px-4 py-3">Order</th>
                          <th className="px-4 py-3">Method</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EAE2D8]">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-4 py-3 font-mono text-[11px]">
                              {p.transactionId}
                            </td>
                            <td className="px-4 py-3 font-medium">
                              {p.orderNumber}
                            </td>
                            <td className="px-4 py-3 uppercase">
                              {p.paymentMethod}
                            </td>
                            <td className="px-4 py-3">{formatPrice(p.amount)}</td>
                            <td className="px-4 py-3 uppercase font-semibold">
                              {p.paymentStatus.replace(/_/g, " ")}
                            </td>
                            <td className="px-4 py-3 text-[#6B5F56]">
                              {new Date(p.paymentDate).toLocaleDateString("en-IN")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* 4. MY REVIEWS */}
            {tab === "reviews" && <MyReviewsTab />}

            {/* 5. SAVED ADDRESSES */}
            {tab === "addresses" && (
              <div className="space-y-6">
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  SAVED ADDRESSES
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(user.addresses || []).map((a) => (
                    <div
                      key={a.id || a.line1}
                      className="rounded-[10px] bg-[#FFFFFF] border border-[#D8CFC4] p-4 flex justify-between gap-3"
                    >
                      <div className="text-[12.5px] text-[#4A403A]">
                        <p className="font-semibold text-[#211A16] uppercase text-[11px]">
                          {a.label || "Saved Address"}
                        </p>
                        <p className="mt-1">{a.line1}</p>
                        <p>
                          {a.city}, {a.state} {a.postalCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(a.id)}
                        className="text-[#6B5F56] hover:text-red-700 cursor-pointer h-fit"
                        aria-label="Remove address"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddAddress}
                  className="rounded-[10px] bg-[#FFFFFF] border border-[#E5DDD3] p-5 space-y-3"
                >
                  <p className="text-[11px] uppercase tracking-[0.12em] font-semibold text-[#211A16]">
                    Add New Address
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      value={newAddrLabel}
                      onChange={(e) => setNewAddrLabel(e.target.value)}
                      placeholder="Label (Home / Office)"
                      className="px-3 py-2 bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px]"
                    />
                    <input
                      required
                      value={newAddrLine}
                      onChange={(e) => setNewAddrLine(e.target.value)}
                      placeholder="Street Address *"
                      className="px-3 py-2 bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px]"
                    />
                    <input
                      required
                      value={newAddrCity}
                      onChange={(e) => setNewAddrCity(e.target.value)}
                      placeholder="City *"
                      className="px-3 py-2 bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px]"
                    />
                    <input
                      required
                      value={newAddrState}
                      onChange={(e) => setNewAddrState(e.target.value)}
                      placeholder="State *"
                      className="px-3 py-2 bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px]"
                    />
                    <input
                      required
                      value={newAddrPin}
                      onChange={(e) => setNewAddrPin(e.target.value)}
                      placeholder="PIN Code *"
                      className="px-3 py-2 bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isBlocked}
                    className="bg-[#211A16] text-white text-[11px] tracking-[0.14em] uppercase px-6 py-2.5 cursor-pointer"
                  >
                    SAVE ADDRESS
                  </button>
                </form>
              </div>
            )}

            {/* 6. CHANGE MOBILE NUMBER (WITH WHATSAPP OTP) */}
            {tab === "change-phone" && (
              <div className="rounded-[10px] bg-[#FFFFFF] border border-[#E5DDD3] p-6 max-w-[500px] space-y-4">
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  CHANGE MOBILE NUMBER
                </h2>
                <p className="text-[12.5px] text-[#6B5F56]">
                  Current verified number:{" "}
                  <strong className="text-[#211A16]">
                    {user.phone || "None"}
                  </strong>
                  . A WhatsApp OTP will be sent to your new number before updating.
                </p>

                {phoneStep === "input" ? (
                  <form onSubmit={handleRequestPhoneChange} className="space-y-4">
                    <div className="flex gap-2">
                      <select
                        value={newCountryCode}
                        onChange={(e) => setNewCountryCode(e.target.value)}
                        className="px-3 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px]"
                      >
                        <option value="+91">+91</option>
                        <option value="+1">+1</option>
                        <option value="+44">+44</option>
                        <option value="+971">+971</option>
                      </select>
                      <input
                        required
                        type="tel"
                        disabled={isBlocked}
                        value={newPhone}
                        onChange={(e) => setNewPhone(e.target.value)}
                        placeholder="New WhatsApp mobile number"
                        className="flex-1 px-3.5 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] text-[13px]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isBlocked}
                      className="bg-[#211A16] text-white text-[11px] tracking-[0.15em] uppercase px-7 py-3 cursor-pointer"
                    >
                      SEND WHATSAPP OTP
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyPhoneChange} className="space-y-4">
                    <p className="text-[12px] text-[#4A403A]">
                      Enter the 6-digit OTP sent to{" "}
                      <strong>{pendingNormalizedPhone}</strong>
                    </p>
                    {phonePreviewOtp && (
                      <p className="p-2 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                        Local Preview OTP: <strong className="font-mono">{phonePreviewOtp}</strong>
                      </p>
                    )}
                    <input
                      required
                      maxLength={6}
                      value={phoneOtp}
                      onChange={(e) =>
                        setPhoneOtp(e.target.value.replace(/\D/g, ""))
                      }
                      placeholder="6-digit OTP"
                      className="w-full px-4 py-2.5 bg-[#F8F5F0] border border-[#D8CFC4] font-mono text-center tracking-[0.3em]"
                    />
                    <div className="flex gap-3">
                      <button
                        type="submit"
                        className="bg-[#211A16] text-white text-[11px] tracking-[0.15em] uppercase px-6 py-3 cursor-pointer"
                      >
                        VERIFY &amp; UPDATE NUMBER
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhoneStep("input")}
                        className="px-4 py-3 border border-[#D8CFC4] text-[11px] uppercase cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* 7. WISHLIST */}
            {tab === "wishlist" && (
              <div>
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  SAVED WISHLIST ({wishlistedProducts.length})
                </h2>
                {wishlistedProducts.length === 0 ? (
                  <p className="mt-4 text-[13px] text-[#6B5F56]">
                    No saved tees yet.
                  </p>
                ) : (
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                    {wishlistedProducts.map((p) => (
                      <ProductCard key={p.id} product={p} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
