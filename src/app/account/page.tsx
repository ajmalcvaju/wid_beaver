"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  LogOut,
  Package,
  Shield,
  User,
  CreditCard,
  MapPin,
  Phone,
  Star,
  BadgeCheck,
  ShieldAlert,
  Trash2,
  ShoppingBag,
  Wallet,
  Clock,
  CheckCircle2,
  Calendar,
  Mail,
  ChevronRight,
  Lock,
  Plus,
  Home,
  Building2,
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
import { MyReviewsTab } from "@/components/account/MyReviewsTab";
import { WhatsAppAuthCard } from "@/components/account/WhatsAppAuthCard";
import type { Address, Order, PaymentRecord } from "@/types/ecommerce";

type AccountTab =
  | "profile"
  | "orders"
  | "payments"
  | "reviews"
  | "addresses"
  | "change-phone";

export default function AccountPage() {
  const { user, signOut, updateLocalUser } = useStore();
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
  const [newAddrCountry, setNewAddrCountry] = useState("India");
  const [newAddrDefault, setNewAddrDefault] = useState(false);
  const [showProfileAddAddress, setShowProfileAddAddress] = useState(false);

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
    const existingAddresses = user.addresses || [];
    const trimmedLine = addressLine.trim();
    let nextAddresses = existingAddresses;
    if (trimmedLine) {
      const hasDefault = existingAddresses.some((a) => a.isDefault);
      const alreadyExists = existingAddresses.some(
        (a) =>
          a.line1.trim().toLowerCase() === trimmedLine.toLowerCase() &&
          a.postalCode.trim() === pinCode.trim()
      );
      if (!alreadyExists) {
        nextAddresses = [
          ...existingAddresses.map((a) => (hasDefault ? a : { ...a, isDefault: false })),
          {
            id: `addr-${Date.now()}`,
            label: "Home",
            addressType: "Home",
            isDefault: !hasDefault,
            fullName: displayName.trim() || user.displayName,
            phone: user.phone || "",
            email: email.trim().toLowerCase() || user.email || "",
            line1: trimmedLine,
            city: city.trim(),
            state: stateName.trim(),
            postalCode: pinCode.trim(),
            country: country.trim() || "India",
          },
        ];
      }
    }
    const updated = await updateCustomerProfile({
      ...user,
      displayName: displayName.trim() || user.displayName,
      email: email.trim().toLowerCase(),
      gender,
      dateOfBirth,
      addressLine: trimmedLine,
      city: city.trim(),
      state: stateName.trim(),
      pinCode: pinCode.trim(),
      country: country.trim() || "India",
      addresses: nextAddresses,
    });
    updateLocalUser(updated);
    showToast("Profile updated successfully.");
  }

  async function handleAddAddress(e?: React.FormEvent) {
    e?.preventDefault();
    if (!user || isBlocked) return;
    if (!newAddrLine.trim() || !newAddrCity.trim() || !newAddrState.trim() || !newAddrPin.trim()) {
      setError("Please fill in Street Address, City, State, and PIN Code.");
      return;
    }
    const existing = user.addresses || [];
    const shouldBeDefault = newAddrDefault || existing.length === 0;
    const addrType =
      newAddrLabel === "Office"
        ? "Office"
        : newAddrLabel === "Home"
        ? "Home"
        : "Other";
    const nextAddr: Address = {
      id: `addr-${Date.now()}`,
      label: newAddrLabel.trim() || "Home",
      addressType: addrType,
      isDefault: shouldBeDefault,
      fullName: user.displayName,
      phone: user.phone || "",
      email: user.email || "",
      line1: newAddrLine.trim(),
      city: newAddrCity.trim(),
      state: newAddrState.trim(),
      postalCode: newAddrPin.trim(),
      country: newAddrCountry.trim() || "India",
    };
    const nextList = [
      ...existing.map((a) => (shouldBeDefault ? { ...a, isDefault: false } : a)),
      nextAddr,
    ];
    const updated = await updateCustomerProfile({
      ...user,
      ...(shouldBeDefault
        ? {
            addressLine: nextAddr.line1,
            city: nextAddr.city,
            state: nextAddr.state,
            pinCode: nextAddr.postalCode,
            country: nextAddr.country,
          }
        : {}),
      addresses: nextList,
    });
    updateLocalUser(updated);
    setNewAddrLabel("Home");
    setNewAddrLine("");
    setNewAddrCity("");
    setNewAddrState("");
    setNewAddrPin("");
    setNewAddrCountry("India");
    setNewAddrDefault(false);
    setShowProfileAddAddress(false);
    showToast(`Address "${nextAddr.label}" saved.`);
  }

  async function handleSetDefaultAddress(id?: string) {
    if (!user || isBlocked || !id) return;
    const existing = user.addresses || [];
    const target = existing.find((a) => a.id === id);
    if (!target) return;
    const nextList = existing.map((a) => ({ ...a, isDefault: a.id === id }));
    const updated = await updateCustomerProfile({
      ...user,
      addressLine: target.line1,
      city: target.city,
      state: target.state,
      pinCode: target.postalCode,
      country: target.country || "India",
      addresses: nextList,
    });
    updateLocalUser(updated);
    showToast(`"${target.label || "Address"}" set as default shipping address.`);
  }

  async function handleDeleteAddress(id?: string) {
    if (!user || isBlocked || !id) return;
    const remaining = (user.addresses || []).filter((a) => a.id !== id);
    if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    const nextDefault = remaining.find((a) => a.isDefault);
    const updated = await updateCustomerProfile({
      ...user,
      ...(nextDefault
        ? {
            addressLine: nextDefault.line1,
            city: nextDefault.city,
            state: nextDefault.state,
            pinCode: nextDefault.postalCode,
            country: nextDefault.country || "India",
          }
        : {}),
      addresses: remaining,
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

  const initials = (user.displayName || "WB")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || "")
    .join("") || "WB";

  return (
    <section className="w-full min-h-[80vh] bg-[#F8F5F0] py-10 lg:py-14">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 space-y-7">
        {/* Blocked Account Notice */}
        {isBlocked && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-[13px] text-red-800 flex items-start gap-3 shadow-sm">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            <div>
              <strong>Your account is currently blocked.</strong>{" "}
              {user.blockedReason && `Reason: ${user.blockedReason}. `}
              You cannot place new orders, submit reviews, or modify your profile. Please contact support@wildbeaver.in.
            </div>
          </div>
        )}

        {/* Top Identity Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] shadow-[0_12px_36px_rgba(33,26,22,0.05)]">
          <div className="h-1 w-full bg-gradient-to-r from-[#211A16] via-[#A98B5E] to-[#211A16]" />
          <div className="p-6 sm:p-7 flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4 sm:gap-5">
              {/* Monogram Avatar */}
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#211A16] text-[#F8F5F0] flex items-center justify-center font-serif text-[20px] sm:text-[22px] tracking-[0.06em] shadow-md ring-4 ring-[#F4EFE8] shrink-0">
                {initials}
              </div>

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#8E8278]">
                    Customer Account
                  </p>
                  {user.phoneVerified && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold tracking-[0.08em] uppercase px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[#15803D]">
                      <BadgeCheck className="w-3 h-3 text-[#16A34A]" />
                      Verified WhatsApp
                    </span>
                  )}
                </div>

                <h1 className="mt-1 font-serif text-[26px] sm:text-[30px] leading-tight uppercase text-[#211A16]">
                  {user.displayName}
                </h1>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#6B5F56]">
                  {user.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#A98B5E]" />
                      {user.phone}
                    </span>
                  )}
                  {user.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#A98B5E]" />
                      {user.email}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#A98B5E]" />
                    Member since{" "}
                    {new Date(user.createdAt).toLocaleDateString("en-IN", {
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11px] font-semibold tracking-[0.13em] uppercase px-5 py-2.5 hover:bg-[#332822] transition-colors shadow-sm"
                >
                  <Shield className="w-3.5 h-3.5 text-[#A98B5E]" />
                  Admin Dashboard
                </Link>
              )}
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DFD6CB] bg-[#FAF8F5] text-[#211A16] text-[11px] font-semibold tracking-[0.13em] uppercase px-4 py-2.5 hover:bg-[#211A16] hover:text-[#F8F5F0] hover:border-[#211A16] transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* Account Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "Total Orders",
              value: String(stats.totalOrders),
              icon: ShoppingBag,
              accent: "bg-[#F4EFE8] text-[#211A16]",
            },
            {
              label: "Total Spent",
              value: formatPrice(stats.totalSpent),
              icon: Wallet,
              accent: "bg-[#FAF3E6] text-[#9A7A4A]",
            },
            {
              label: "Pending Orders",
              value: String(stats.pending),
              icon: Clock,
              accent: "bg-amber-50 text-amber-700",
            },
            {
              label: "Completed Orders",
              value: String(stats.completed),
              icon: CheckCircle2,
              accent: "bg-emerald-50 text-emerald-700",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] p-5 shadow-[0_4px_16px_rgba(33,26,22,0.03)] hover:shadow-[0_8px_24px_rgba(33,26,22,0.06)] transition-shadow flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.14em] uppercase text-[#7A6E65]">
                    {card.label}
                  </p>
                  <p className="mt-1.5 font-serif text-[26px] leading-none text-[#211A16]">
                    {card.value}
                  </p>
                </div>
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.accent}`}
                >
                  <Icon className="w-4.5 h-4.5" />
                </div>
              </div>
            );
          })}
        </div>

        {notice && (
          <div className="px-4 py-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[12.5px] text-emerald-800 flex items-center gap-2.5 shadow-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            {notice}
          </div>
        )}
        {error && (
          <div className="px-4 py-3.5 rounded-xl bg-red-50 border border-red-200 text-[12.5px] text-red-700 shadow-sm">
            {error}
          </div>
        )}

        {/* Sidebar + Active Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <aside className="lg:col-span-3 rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] p-2.5 shadow-[0_6px_22px_rgba(33,26,22,0.04)] space-y-1">
            {[
              { id: "profile" as const, label: "My Profile & Email", icon: User, count: null },
              { id: "orders" as const, label: "My Orders", icon: Package, count: orders.length },
              {
                id: "payments" as const,
                label: "Payment History",
                icon: CreditCard,
                count: payments.length,
              },
              { id: "reviews" as const, label: "My Reviews", icon: Star, count: null },
              {
                id: "addresses" as const,
                label: "Saved Addresses",
                icon: MapPin,
                count: (user.addresses || []).length || null,
              },
              { id: "change-phone" as const, label: "Change Mobile", icon: Phone, count: null },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError("");
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-3 rounded-xl text-[11.5px] tracking-[0.07em] uppercase font-semibold transition-all cursor-pointer ${
                    isActive
                      ? "bg-[#211A16] text-[#F8F5F0] shadow-sm"
                      : "text-[#4A403A] hover:bg-[#F6F1EA] hover:text-[#211A16]"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? "text-[#A98B5E]" : "text-[#8E8278]"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== null ? (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold leading-none ${
                        isActive
                          ? "bg-[#F8F5F0]/15 text-[#F8F5F0]"
                          : "bg-[#F2ECE4] text-[#5C5148]"
                      }`}
                    >
                      {item.count}
                    </span>
                  ) : (
                    isActive && <ChevronRight className="w-3.5 h-3.5 text-[#A98B5E] shrink-0" />
                  )}
                </button>
              );
            })}
          </aside>

          <div className="lg:col-span-9">
            {/* 1. MY PROFILE & EMAIL */}
            {tab === "profile" && (
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] shadow-[0_8px_28px_rgba(33,26,22,0.04)] p-6 sm:p-8 space-y-6"
              >
                <div className="pb-4 border-b border-[#EFE8DF] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                      My Profile
                    </h2>
                    <p className="text-[12px] text-[#7A6E65] mt-0.5">
                      Manage your personal details and default shipping address for faster checkout.
                    </p>
                  </div>
                </div>

                {/* Personal Details */}
                <div className="space-y-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A98B5E]">
                    Personal Information
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                        Full Name
                      </label>
                      <input
                        required
                        disabled={isBlocked}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                        Verified Mobile Number
                      </label>
                      <div className="relative flex items-center">
                        <input
                          disabled
                          value={user.phone || "Not linked"}
                          className="w-full pl-3.5 pr-9 py-2.5 rounded-xl bg-[#F2ECE4]/70 border border-[#E2D9CE] text-[13.5px] text-[#6B5F56] cursor-not-allowed"
                        />
                        <Lock className="w-3.5 h-3.5 text-[#8E8278] absolute right-3.5 pointer-events-none" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                        Email Address{" "}
                        <span className="font-normal text-[#8E8278] lowercase tracking-normal">
                          (optional)
                        </span>
                      </label>
                      <input
                        type="email"
                        disabled={isBlocked}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] placeholder:text-[#9C9187] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        disabled={isBlocked}
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1.5">
                        Gender
                      </label>
                      <select
                        disabled={isBlocked}
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13.5px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all disabled:opacity-60"
                      >
                        <option value="">Prefer not to say</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Shipping Addresses (Add one by one + manage multiple) */}
                <div className="pt-5 border-t border-[#EFE8DF] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#A98B5E]">
                        Shipping Addresses ({(user.addresses || []).length})
                      </p>
                      <p className="text-[11.5px] text-[#7A6E65] mt-0.5">
                        Fill in an address and click Add Address — you can add as many addresses as you need.
                      </p>
                    </div>
                  </div>

                  {/* Saved Addresses List */}
                  {(user.addresses || []).length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(user.addresses || []).map((a) => (
                        <div
                          key={a.id || `${a.line1}-${a.postalCode}`}
                          className={`rounded-xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                            a.isDefault
                              ? "bg-[#FAF6F0] border-[#A98B5E]/60 shadow-sm"
                              : "bg-[#FAF8F5] border-[#E5DDD2]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#211A16]">
                                  {a.label === "Office" ? (
                                    <Building2 className="w-3.5 h-3.5 text-[#A98B5E]" />
                                  ) : (
                                    <Home className="w-3.5 h-3.5 text-[#A98B5E]" />
                                  )}
                                  {a.label || "Saved Address"}
                                </span>
                                {a.isDefault && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#211A16] text-[#F8F5F0] text-[9px] font-semibold uppercase tracking-[0.1em]">
                                    Default
                                  </span>
                                )}
                              </div>
                              <p className="text-[12.5px] text-[#3E352F] leading-snug">
                                {a.line1}
                              </p>
                              <p className="text-[12px] text-[#6B5F56]">
                                {a.city}, {a.state} — {a.postalCode}
                                {a.country ? `, ${a.country}` : ""}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={isBlocked}
                              onClick={() => handleDeleteAddress(a.id)}
                              className="p-1.5 rounded-lg text-[#8E8278] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              aria-label="Remove address"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {!a.isDefault && (
                            <button
                              type="button"
                              disabled={isBlocked}
                              onClick={() => handleSetDefaultAddress(a.id)}
                              className="self-start text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#A98B5E] hover:text-[#211A16] underline underline-offset-4 cursor-pointer"
                            >
                              Set as Default
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Single Add-Address Form (auto-open when 0 addresses, or toggled via "+ Add Another Address") */}
                  {(user.addresses || []).length === 0 || showProfileAddAddress ? (
                    <div className="rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#211A16]">
                          {(user.addresses || []).length === 0
                            ? "Add Your Shipping Address"
                            : `Add Address #${(user.addresses || []).length + 1}`}
                        </p>
                        <div className="flex items-center gap-1.5">
                          {(["Home", "Office", "Other"] as const).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setNewAddrLabel(preset)}
                              className={`px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.1em] cursor-pointer transition-colors ${
                                newAddrLabel === preset
                                  ? "bg-[#211A16] text-[#F8F5F0]"
                                  : "bg-[#FFFFFF] text-[#6B5F56] border border-[#DFD6CB] hover:text-[#211A16]"
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1">
                            Street Address *
                          </label>
                          <input
                            disabled={isBlocked}
                            value={newAddrLine}
                            onChange={(e) => setNewAddrLine(e.target.value)}
                            placeholder="House / Flat No., Street, Landmark"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#DFD6CB] text-[13px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1">
                            City *
                          </label>
                          <input
                            disabled={isBlocked}
                            value={newAddrCity}
                            onChange={(e) => setNewAddrCity(e.target.value)}
                            placeholder="e.g. Kochi"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#DFD6CB] text-[13px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1">
                            State *
                          </label>
                          <input
                            disabled={isBlocked}
                            value={newAddrState}
                            onChange={(e) => setNewAddrState(e.target.value)}
                            placeholder="e.g. Kerala"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#DFD6CB] text-[13px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1">
                            PIN Code *
                          </label>
                          <input
                            disabled={isBlocked}
                            value={newAddrPin}
                            onChange={(e) => setNewAddrPin(e.target.value)}
                            placeholder="e.g. 682001"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#DFD6CB] text-[13px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] mb-1">
                            Country
                          </label>
                          <input
                            disabled={isBlocked}
                            value={newAddrCountry}
                            onChange={(e) => setNewAddrCountry(e.target.value)}
                            placeholder="India"
                            className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFFFF] border border-[#DFD6CB] text-[13px] text-[#211A16] placeholder:text-[#9C9187] focus:border-[#211A16] focus:ring-2 focus:ring-[#211A16]/10 focus:outline-none transition-all"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-[12px] text-[#5C5148] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newAddrDefault || (user.addresses || []).length === 0}
                            disabled={(user.addresses || []).length === 0}
                            onChange={(e) => setNewAddrDefault(e.target.checked)}
                            className="accent-[#211A16] rounded"
                          />
                          Set as default shipping address
                        </label>
                        <div className="flex items-center gap-2">
                          {(user.addresses || []).length > 0 && (
                            <button
                              type="button"
                              onClick={() => setShowProfileAddAddress(false)}
                              className="rounded-xl border border-[#DFD6CB] bg-[#FFFFFF] text-[#5C5148] text-[10.5px] font-semibold tracking-[0.12em] uppercase px-4 py-2.5 hover:text-[#211A16] transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBlocked}
                            onClick={() => handleAddAddress()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[10.5px] font-semibold tracking-[0.14em] uppercase px-5 py-2.5 hover:bg-[#332822] transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#A98B5E]" />
                            Save This Address
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={() => setShowProfileAddAddress(true)}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBBFB0] bg-[#FAF8F5] py-3.5 text-[11px] font-semibold tracking-[0.14em] uppercase text-[#211A16] hover:border-[#211A16] hover:bg-[#F4EFE8] transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-4 h-4 text-[#A98B5E]" />
                      Add Another Address
                    </button>
                  )}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isBlocked}
                    className="rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11.5px] font-semibold tracking-[0.15em] uppercase px-8 py-3.5 cursor-pointer hover:bg-[#332822] active:scale-[0.99] transition-all shadow-[0_8px_20px_rgba(33,26,22,0.16)] disabled:opacity-50"
                  >
                    Save Profile
                  </button>
                </div>
              </form>
            )}

            {/* 2. MY ORDERS & ORDER DETAILS */}
            {tab === "orders" && (
              <div className="space-y-4">
                <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                  MY ORDERS ({orders.length})
                </h2>
                {orders.length === 0 ? (
                  <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] p-10 text-center space-y-3 shadow-[0_6px_22px_rgba(33,26,22,0.03)]">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F4EFE8] flex items-center justify-center text-[#A98B5E]">
                      <Package className="w-5 h-5" />
                    </div>
                    <p className="font-serif text-[19px] text-[#211A16]">
                      No Orders Yet
                    </p>
                    <p className="text-[12.5px] text-[#6B5F56] max-w-[300px] mx-auto">
                      Explore our heavyweight 240–260 GSM tees and track every delivery live on WhatsApp.
                    </p>
                    <div className="pt-2">
                      <Link
                        href="/shop"
                        className="inline-flex items-center gap-2 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11px] font-semibold tracking-[0.14em] uppercase px-6 py-3 hover:bg-[#332822] transition-colors"
                      >
                        Explore Collection
                      </Link>
                    </div>
                  </div>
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
                  <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] p-10 text-center space-y-2.5 shadow-[0_6px_22px_rgba(33,26,22,0.03)]">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F4EFE8] flex items-center justify-center text-[#A98B5E]">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <p className="font-serif text-[19px] text-[#211A16]">
                      No Transactions Yet
                    </p>
                    <p className="text-[12.5px] text-[#6B5F56]">
                      Your Razorpay &amp; COD payment receipts will appear here once you place an order.
                    </p>
                  </div>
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                      Saved Addresses ({(user.addresses || []).length})
                    </h2>
                    <p className="text-[12px] text-[#7A6E65] mt-0.5">
                      Add multiple delivery addresses and switch your default anytime.
                    </p>
                  </div>
                </div>

                {(user.addresses || []).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(user.addresses || []).map((a) => (
                      <div
                        key={a.id || a.line1}
                        className={`rounded-2xl bg-[#FFFFFF] border p-5 flex flex-col justify-between gap-3 shadow-[0_4px_16px_rgba(33,26,22,0.03)] ${
                          a.isDefault ? "border-[#A98B5E]/70" : "border-[#E5DDD2]"
                        }`}
                      >
                        <div className="flex justify-between gap-3">
                          <div className="text-[12.5px] text-[#4A403A] space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 font-semibold text-[#211A16] uppercase text-[11px] tracking-[0.08em]">
                                {a.label === "Office" ? (
                                  <Building2 className="w-3.5 h-3.5 text-[#A98B5E]" />
                                ) : (
                                  <Home className="w-3.5 h-3.5 text-[#A98B5E]" />
                                )}
                                {a.label || "Saved Address"}
                              </span>
                              {a.isDefault && (
                                <span className="px-2 py-0.5 rounded-full bg-[#211A16] text-[#F8F5F0] text-[9px] font-semibold uppercase tracking-[0.1em]">
                                  Default
                                </span>
                              )}
                            </div>
                            <p className="pt-0.5 text-[#211A16]">{a.line1}</p>
                            <p className="text-[#6B5F56]">
                              {a.city}, {a.state} — {a.postalCode}
                              {a.country ? `, ${a.country}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(a.id)}
                            className="p-1.5 rounded-lg text-[#8E8278] hover:text-red-600 hover:bg-red-50 cursor-pointer h-fit transition-colors"
                            aria-label="Remove address"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        {!a.isDefault && (
                          <button
                            type="button"
                            disabled={isBlocked}
                            onClick={() => handleSetDefaultAddress(a.id)}
                            className="self-start text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#A98B5E] hover:text-[#211A16] underline underline-offset-4 cursor-pointer"
                          >
                            Set as Default
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={handleAddAddress}
                  className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] shadow-[0_8px_28px_rgba(33,26,22,0.04)] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFE8DF]">
                    <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#211A16]">
                      Add New Address
                    </p>
                    <div className="flex items-center gap-1.5">
                      {(["Home", "Office", "Other"] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNewAddrLabel(preset)}
                          className={`px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.1em] cursor-pointer transition-colors ${
                            newAddrLabel === preset
                              ? "bg-[#211A16] text-[#F8F5F0]"
                              : "bg-[#FAF8F5] text-[#6B5F56] border border-[#DFD6CB] hover:text-[#211A16]"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <input
                      value={newAddrLabel}
                      onChange={(e) => setNewAddrLabel(e.target.value)}
                      placeholder="Label (Home / Office / Parents)"
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:outline-none"
                    />
                    <input
                      required
                      value={newAddrLine}
                      onChange={(e) => setNewAddrLine(e.target.value)}
                      placeholder="Street Address / Flat / Landmark *"
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:outline-none"
                    />
                    <input
                      required
                      value={newAddrCity}
                      onChange={(e) => setNewAddrCity(e.target.value)}
                      placeholder="City *"
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:outline-none"
                    />
                    <input
                      required
                      value={newAddrState}
                      onChange={(e) => setNewAddrState(e.target.value)}
                      placeholder="State *"
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:outline-none"
                    />
                    <input
                      required
                      value={newAddrPin}
                      onChange={(e) => setNewAddrPin(e.target.value)}
                      placeholder="PIN Code *"
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:outline-none"
                    />
                    <input
                      value={newAddrCountry}
                      onChange={(e) => setNewAddrCountry(e.target.value)}
                      placeholder="Country"
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:bg-[#FFFFFF] focus:border-[#211A16] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-[12px] text-[#5C5148] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newAddrDefault}
                        onChange={(e) => setNewAddrDefault(e.target.checked)}
                        className="accent-[#211A16]"
                      />
                      Set as default shipping address
                    </label>
                    <button
                      type="submit"
                      disabled={isBlocked}
                      className="rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11px] font-semibold tracking-[0.14em] uppercase px-6 py-3 cursor-pointer hover:bg-[#332822] transition-colors disabled:opacity-50"
                    >
                      Save Address
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 6. CHANGE MOBILE NUMBER (WITH WHATSAPP OTP) */}
            {tab === "change-phone" && (
              <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD2] shadow-[0_8px_28px_rgba(33,26,22,0.04)] p-6 sm:p-8 max-w-[540px] space-y-5">
                <div className="pb-4 border-b border-[#EFE8DF]">
                  <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
                    Change Mobile Number
                  </h2>
                  <p className="text-[12.5px] text-[#6B5F56] mt-1">
                    Current verified number:{" "}
                    <strong className="text-[#211A16]">
                      {user.phone || "None"}
                    </strong>
                    . We&apos;ll send a WhatsApp OTP to verify your new number before updating.
                  </p>
                </div>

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
          </div>
        </div>
      </div>
    </section>
  );
}
