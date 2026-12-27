"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Lock, Truck, FileText, AlertCircle, MapPin, Plus, Tag, X } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  calculateGstBreakdown,
  checkPinServiceabilityClient,
  placeServerVerifiedOrder,
} from "@/lib/firebase/commerce";
import { openGstInvoicePrintView } from "@/lib/invoices/gstInvoice";
import { updateCustomerProfile } from "@/lib/firebase/customers";
import { fetchOrders } from "@/lib/firebase/firestore";
import { trackCommerceEvent } from "@/lib/analytics/tracker";
import { formatPrice } from "@/lib/format";
import { WhatsAppAuthCard } from "@/components/account/WhatsAppAuthCard";
import type { Order, ServiceabilityResult } from "@/types/ecommerce";

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (
    event: string,
    handler: (resp: { error?: { description?: string } }) => void
  ) => void;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { cart, cartSubtotal, clearCart, user, coupons, settings, updateLocalUser } = useStore();
  const [fullName, setFullName] = useState(user?.displayName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [line1, setLine1] = useState(user?.addressLine || "");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState(user?.city || "");
  const [stateName, setStateName] = useState(user?.state || "");
  const [postalCode, setPostalCode] = useState(user?.pinCode || "");
  const [addressType, setAddressType] = useState<"Home" | "Office" | "Other">("Home");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "online">("online");
  const [couponCode, setCouponCode] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [couponError, setCouponError] = useState("");
  const [hasPreviousOrders, setHasPreviousOrders] = useState(false);
  const [serviceability, setServiceability] = useState<ServiceabilityResult | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<
        "fullName" | "phone" | "email" | "line1" | "city" | "stateName" | "postalCode",
        string
      >
    >
  >({});
  const clearFieldError = (
    field: "fullName" | "phone" | "email" | "line1" | "city" | "stateName" | "postalCode"
  ) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };
  const [idempotencyKey] = useState(() => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string | "new">("");
  const [savingNewAddress, setSavingNewAddress] = useState(false);
  const [addressSavedMsg, setAddressSavedMsg] = useState("");

  const savedAddresses = user?.addresses || [];

  const isCurrentAddressAlreadySaved = savedAddresses.some(
    (a) =>
      a.line1.trim().toLowerCase() === line1.trim().toLowerCase() &&
      a.postalCode.trim() === postalCode.trim()
  );

  async function handleSetDefaultAddress(addrKey: string) {
    if (!user) return;
    const target = savedAddresses.find((a) => (a.id || a.line1) === addrKey);
    if (!target) return;
    setSavingNewAddress(true);
    try {
      const nextList = savedAddresses.map((a) => ({
        ...a,
        isDefault: (a.id || a.line1) === addrKey,
      }));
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
      applySavedAddress({ ...target, isDefault: true });
      setAddressSavedMsg(`"${target.label || target.addressType || "Address"}" set as default!`);
      setTimeout(() => setAddressSavedMsg(""), 2500);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Could not update default address."
      );
    } finally {
      setSavingNewAddress(false);
    }
  }

  async function handleSaveNewAddress() {
    if (!user) return;
    if (!line1.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      setCheckoutError("Please fill in Address Line 1, City, State, and PIN Code before saving.");
      return;
    }
    setCheckoutError("");
    setSavingNewAddress(true);
    try {
      const nextAddr = {
        id: `addr-${Date.now()}`,
        label: addressType,
        addressType,
        isDefault: savedAddresses.length === 0,
        fullName: fullName.trim() || user.displayName,
        phone: phone.trim() || user.phone || "",
        email: email.trim() || user.email || "",
        line1: line1.trim(),
        line2: line2.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: "India",
      };
      const updated = await updateCustomerProfile({
        ...user,
        ...(savedAddresses.length === 0
          ? {
              addressLine: nextAddr.line1,
              city: nextAddr.city,
              state: nextAddr.state,
              pinCode: nextAddr.postalCode,
              country: "India",
            }
          : {}),
        addresses: [...savedAddresses, nextAddr],
      });
      updateLocalUser(updated);
      setSelectedAddressId(nextAddr.id);
      setAddressSavedMsg(`"${addressType}" address saved to your account!`);
      setTimeout(() => setAddressSavedMsg(""), 3000);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : "Could not save address."
      );
    } finally {
      setSavingNewAddress(false);
    }
  }

  function applySavedAddress(addr: (typeof savedAddresses)[number]) {
    setSelectedAddressId(addr.id || addr.line1);
    if (addr.fullName) setFullName(addr.fullName);
    if (addr.phone) setPhone(addr.phone);
    if (addr.email) setEmail(addr.email);
    setLine1(addr.line1 || "");
    setLine2(addr.line2 || addr.landmark || "");
    setCity(addr.city || "");
    setStateName(addr.state || "");
    setPostalCode(addr.postalCode || "");
    const t = addr.addressType || (addr.label === "Office" ? "Office" : addr.label === "Other" ? "Other" : "Home");
    setAddressType(t);
  }

  // Auto-populate contact + default saved address when user loads
  useEffect(() => {
    if (!user) return;
    if (!fullName && user.displayName) setFullName(user.displayName);
    if (!email && user.email) setEmail(user.email);
    if (!phone && user.phone) setPhone(user.phone);

    if (!line1 && !city && !postalCode) {
      const list = user.addresses || [];
      const def = list.find((a) => a.isDefault) || list[0];
      if (def) {
        applySavedAddress(def);
      } else if (user.addressLine || user.city || user.pinCode) {
        setLine1(user.addressLine || "");
        setCity(user.city || "");
        setStateName(user.state || "");
        setPostalCode(user.pinCode || "");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Check if customer already has a previous valid order (for firstOrderOnly coupons)
  useEffect(() => {
    if (!user || user.role === "admin") {
      setHasPreviousOrders(false);
      return;
    }
    let active = true;
    fetchOrders(user.uid)
      .then((list) => {
        if (!active) return;
        const priorValid = list.some(
          (o) =>
            o.status !== "pending" &&
            o.status !== "cancelled" &&
            o.status !== "payment_failed"
        );
        setHasPreviousOrders(priorValid);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const availableCoupons = coupons
    .filter((c) => {
      if (!c.active) return false;
      if (c.expiresAt) {
        const dt = new Date(c.expiresAt);
        if (/^\d{4}-\d{2}-\d{2}$/.test(c.expiresAt)) {
          dt.setHours(23, 59, 59, 999);
        }
        if (dt.getTime() < Date.now()) return false;
      }
      return true;
    })
    .map((c) => {
      const minOrder = Number(c.minOrderAmount || 0);
      const firstOrderBlocked = Boolean(c.firstOrderOnly && hasPreviousOrders);
      const repeatCustomerBlocked = Boolean(
        c.repeatCustomersOnly && !hasPreviousOrders
      );
      const scope = c.productScope || "all";
      const targetIds = c.applicableProductIds || [];
      const eligibleItems =
        scope === "selected"
          ? cart.filter((item) => targetIds.includes(item.productId))
          : scope === "exclude"
          ? cart.filter((item) => !targetIds.includes(item.productId))
          : cart;
      const eligibleSubtotal = eligibleItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );
      const productScopeBlocked =
        scope !== "all" && eligibleItems.length === 0;
      const eligible =
        eligibleSubtotal >= minOrder &&
        !firstOrderBlocked &&
        !repeatCustomerBlocked &&
        !productScopeBlocked;
      const rawSavings =
        c.type === "percentage"
          ? Math.round((eligibleSubtotal * c.value) / 100)
          : Math.min(eligibleSubtotal, c.value);
      const savings =
        c.type === "percentage" && c.maxDiscount
          ? Math.min(rawSavings, c.maxDiscount)
          : rawSavings;
      return {
        ...c,
        minOrder,
        firstOrderBlocked,
        repeatCustomerBlocked,
        productScopeBlocked,
        eligibleSubtotal,
        eligibleItemCount: eligibleItems.length,
        eligible,
        savings,
      };
    })
    .sort((a, b) => {
      if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
      return b.savings - a.savings;
    });

  const couponObj = appliedCode
    ? availableCoupons.find(
        (c) => c.code.toUpperCase() === appliedCode.toUpperCase() && c.eligible
      )
    : null;
  const discount = couponObj ? Math.min(cartSubtotal, couponObj.savings) : 0;
  const isLegacyZeroShipping =
    !settings.freeShippingThreshold && !settings.flatShippingRate;
  const effectiveFreeThreshold = isLegacyZeroShipping
    ? 1499
    : (settings.freeShippingThreshold ?? 1499);
  const effectiveFlatShipping = isLegacyZeroShipping
    ? 50
    : (settings.flatShippingRate ?? 50);
  const discountedSubtotal = Math.max(0, cartSubtotal - discount);
  const shippingCost = serviceability?.serviceable
    ? serviceability.shippingCharge
    : discountedSubtotal >= effectiveFreeThreshold
      ? 0
      : effectiveFlatShipping;
  const codCharge =
    paymentMethod === "cod" ? (serviceability?.codCharge ?? settings.codCharge ?? 0) : 0;
  const total = Math.max(0, cartSubtotal - discount + shippingCost + codCharge);

  // Track begin_checkout once when checkout opens with items
  useEffect(() => {
    if (cart.length > 0) {
      trackCommerceEvent("begin_checkout", {
        currency: "INR",
        value: cartSubtotal,
        items: cart.map((i) => ({
          item_id: i.sku,
          item_name: i.name,
          price: i.price,
          quantity: i.quantity,
        })),
      });
    }
  }, [cart.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-check Indian PIN code serviceability when 6 digits are entered
  useEffect(() => {
    const clean = postalCode.replace(/\D/g, "");
    if (clean.length !== 6) {
      setServiceability(null);
      return;
    }
    let active = true;
    setCheckingPin(true);
    checkPinServiceabilityClient(clean, Math.max(0, cartSubtotal - discount), settings)
      .then((res) => {
        if (!active) return;
        setServiceability(res);
        if (res.city && !city) setCity(res.city);
        if (res.state && !stateName) setStateName(res.state);
        if (!res.codAvailable && paymentMethod === "cod") {
          setPaymentMethod("online");
        }
      })
      .finally(() => {
        if (active) setCheckingPin(false);
      });
    return () => {
      active = false;
    };
  }, [postalCode, cartSubtotal, discount, settings]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCheckoutError("");
    if (cart.length === 0) return;
    if (user?.accountStatus === "blocked") return;

    const errors: typeof fieldErrors = {};
    if (!fullName.trim() || fullName.trim().length < 2) {
      errors.fullName = "Please enter your full name.";
    }
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 10) {
      errors.phone = "Please enter a valid 10-digit phone number.";
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Please enter a valid email address.";
    }
    if (!line1.trim() || line1.trim().length < 4) {
      errors.line1 = "Please enter your house/flat no., street, and locality.";
    }
    if (!city.trim()) {
      errors.city = "Please enter your city.";
    }
    if (!stateName.trim()) {
      errors.stateName = "Please enter your state.";
    }
    const cleanPin = postalCode.replace(/\D/g, "");
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      errors.postalCode = "Please enter a valid 6-digit Indian PIN code.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setCheckoutError("Please complete the highlighted shipping details to continue.");
      const firstKey = Object.keys(errors)[0];
      const el = document.getElementById(`checkout-${firstKey}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus();
      }
      return;
    }
    setFieldErrors({});

    if (serviceability && !serviceability.serviceable) {
      setFieldErrors({
        postalCode:
          serviceability.message || `Delivery is not available for PIN ${cleanPin}.`,
      });
      setCheckoutError(
        serviceability.message || `Delivery is not available for PIN ${cleanPin}.`
      );
      return;
    }
    if (paymentMethod === "cod" && serviceability && !serviceability.codAvailable) {
      setCheckoutError("Cash on Delivery is unavailable for this PIN code. Please choose Online Payment.");
      return;
    }

    setSubmitting(true);
    try {
      const finalizeOrder = async (razorpayMeta?: RazorpaySuccessResponse) => {
        const { order } = await placeServerVerifiedOrder({
          items: cart,
          shippingAddress: {
            fullName,
            email: email.trim(),
            phone,
            line1,
            line2,
            city,
            state: stateName,
            postalCode: cleanPin,
            addressType,
            country: "India",
          },
          paymentMethod,
          couponCode: appliedCode || undefined,
          discount,
          shippingCost,
          codCharge,
          userId: user?.uid || "guest",
          settings,
          idempotencyKey,
        });

        // Sync verified Razorpay transaction IDs onto the created Firestore order
        if (razorpayMeta) {
          await fetch("/api/payments/razorpay/verify/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...razorpayMeta,
              orderId: order.id,
            }),
          }).catch(() => {});
        }

        trackCommerceEvent(
          "purchase",
          {
            transaction_id: order.orderNumber,
            currency: "INR",
            value: order.total,
            coupon: order.couponCode || undefined,
            items: order.items.map((i) => ({
              item_id: i.sku,
              item_name: i.name,
              price: i.price,
              quantity: i.quantity,
            })),
          },
          `purchase_${order.id}`
        );

        clearCart();
        setConfirmedOrder(order);
      };

      if (paymentMethod === "online") {
        // 1. Pre-save pending order in Firestore AND create server-side Razorpay Order
        //    so even if the customer closes their browser / UPI app after paying, the order is never lost.
        const gstBreakdown = calculateGstBreakdown(
          Math.max(0, cartSubtotal - discount),
          stateName,
          settings
        );
        const createRes = await fetch("/api/payments/razorpay/create-order/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: total,
            receipt: idempotencyKey,
            notes: {
              customerName: fullName,
              phone,
              pinCode: cleanPin,
            },
            orderDraft: {
              items: cart,
              shippingAddress: {
                fullName,
                email: email.trim(),
                phone,
                line1,
                line2,
                city,
                state: stateName,
                postalCode: cleanPin,
                addressType,
                country: "India",
              },
              subtotal: cartSubtotal,
              discount,
              couponCode: appliedCode || undefined,
              shippingCost,
              codCharge: 0,
              tax: gstBreakdown.totalTax,
              cgst: gstBreakdown.cgst,
              sgst: gstBreakdown.sgst,
              igst: gstBreakdown.igst,
              total,
              userId: user?.uid || "guest",
              idempotencyKey,
            },
          }),
        });
        const createRaw = await createRes.text();
        let createData: {
          razorpayOrderId?: string;
          amount?: number;
          currency?: string;
          keyId?: string;
          orderId?: string;
          orderNumber?: string;
          order?: Order;
          error?: string;
        } = {};
        try {
          createData = createRaw ? JSON.parse(createRaw) : {};
        } catch {
          createData = {};
        }
        if (!createRes.ok || !createData.razorpayOrderId || !createData.keyId) {
          throw new Error(
            createData.error || "Unable to start Razorpay payment. Please try again."
          );
        }

        // 2. Load Razorpay Checkout script on demand
        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded || !window.Razorpay) {
          throw new Error(
            "Could not load Razorpay Checkout. Please check your internet connection and try again."
          );
        }

        // 3. Open Razorpay Checkout modal and await verified payment
        const paymentResult = await new Promise<RazorpaySuccessResponse>(
          (resolve, reject) => {
            let settled = false;
            const rzp = new window.Razorpay!({
              key: createData.keyId!,
              amount: createData.amount || Math.round(total * 100),
              currency: createData.currency || "INR",
              name: "WildBeaver",
              description: `WildBeaver Order (${cart.length} item${cart.length > 1 ? "s" : ""})`,
              order_id: createData.razorpayOrderId!,
              prefill: {
                name: fullName,
                email: email.trim() || undefined,
                contact: phone.replace(/\s+/g, ""),
              },
              notes: {
                store: "wildbeaver.in",
                pinCode: cleanPin,
              },
              theme: { color: "#211A16" },
              handler: (response) => {
                if (!settled) {
                  settled = true;
                  resolve(response);
                }
              },
              modal: {
                ondismiss: () => {
                  if (!settled) {
                    settled = true;
                    reject(
                      new Error(
                        "Payment was cancelled. You can retry online payment or choose Cash on Delivery."
                      )
                    );
                  }
                },
              },
            });

            rzp.on("payment.failed", (resp) => {
              if (!settled) {
                settled = true;
                reject(
                  new Error(
                    resp.error?.description ||
                      "Payment failed. Please try another UPI/Card or Cash on Delivery."
                  )
                );
              }
            });

            rzp.open();
          }
        );

        // 4. Cryptographically verify Razorpay signature & confirm the pre-saved Firestore order on the server
        const verifyRes = await fetch("/api/payments/razorpay/verify/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...paymentResult,
            orderId: createData.orderId,
          }),
        });
        const verifyRaw = await verifyRes.text();
        let verifyData: { verified?: boolean; order?: Order; error?: string } = {};
        try {
          verifyData = verifyRaw ? JSON.parse(verifyRaw) : {};
        } catch {
          verifyData = {};
        }
        if (!verifyRes.ok || !verifyData.verified) {
          throw new Error(
            verifyData.error ||
              "Payment verification failed. If money was deducted, contact support@wildbeaver.in."
          );
        }

        if (verifyData.order) {
          const confirmed = verifyData.order;
          trackCommerceEvent(
            "purchase",
            {
              transaction_id: confirmed.orderNumber,
              currency: "INR",
              value: confirmed.total,
              coupon: confirmed.couponCode || undefined,
              items: confirmed.items.map((i) => ({
                item_id: i.sku,
                item_name: i.name,
                price: i.price,
                quantity: i.quantity,
              })),
            },
            `purchase_${confirmed.id}`
          );
          clearCart();
          setConfirmedOrder(confirmed);
          return;
        }

        // Fallback if server pre-save was unavailable
        await finalizeOrder(paymentResult);
        return;
      }

      await finalizeOrder();
    } catch (err) {
      setCheckoutError(
        (err as Error).message || "Unable to place order. Please review your details and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmedOrder) {
    return (
      <section className="w-full bg-[#F8F5F0] py-16 lg:py-24">
        <div className="max-w-[640px] mx-auto px-6 text-center">
          <CheckCircle2 className="w-12 h-12 text-[#A98B5E] mx-auto stroke-[1.5]" />
          <p className="mt-4 text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56]">
            ORDER CONFIRMED
          </p>
          <h1 className="mt-2 font-serif text-[34px] uppercase text-[#211A16]">
            THANK YOU, {confirmedOrder.shippingAddress.fullName}
          </h1>
          <p className="mt-3 text-[13.5px] text-[#6B5F56]">
            Your WildBeaver order{" "}
            <strong className="text-[#211A16]">
              {confirmedOrder.orderNumber}
            </strong>{" "}
            has been placed. Total:{" "}
            <strong className="text-[#211A16]">
              {formatPrice(confirmedOrder.total)}
            </strong>{" "}
            ({confirmedOrder.paymentMethod === "cod" ? "Cash on Delivery" : "Paid Online"}).
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href={`/track-order?order=${confirmedOrder.orderNumber}`}
              className="bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-7 py-3.5"
            >
              TRACK ORDER
            </Link>
            <button
              type="button"
              onClick={() => openGstInvoicePrintView(confirmedOrder, settings)}
              className="inline-flex items-center gap-2 bg-[#FFFFFF] border border-[#211A16] text-[#211A16] text-[11px] tracking-[0.16em] uppercase px-6 py-3.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              GST INVOICE
            </button>
            {!user && (
              <Link
                href="/account"
                className="bg-[#EAE3DA] border border-[#D8CFC4] text-[#211A16] text-[11px] tracking-[0.16em] uppercase px-6 py-3.5"
              >
                SAVE ACCOUNT WITH WHATSAPP
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (user?.accountStatus === "blocked") {
    return (
      <section className="w-full bg-[#F8F5F0] py-20 text-center px-6">
        <h1 className="font-serif text-[28px] uppercase text-[#211A16]">
          Account Suspended
        </h1>
        <p className="mt-2 text-[13.5px] text-red-700 max-w-[460px] mx-auto">
          Your account is currently blocked from placing new orders.
          {user.blockedReason ? ` Reason: ${user.blockedReason}` : ""} Please contact support@wildbeaver.in.
        </p>
      </section>
    );
  }

  if (cart.length === 0) {
    return (
      <section className="w-full bg-[#F8F5F0] py-20 text-center px-6">
        <h1 className="font-serif text-[30px] text-[#211A16]">
          Your bag is empty
        </h1>
        <Link
          href="/shop"
          className="mt-6 inline-block bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5"
        >
          SHOP T-SHIRTS
        </Link>
      </section>
    );
  }

  if (!user || user.role === "admin") {
    return (
      <div className="w-full bg-[#F8F5F0]">
        <div className="max-w-[460px] mx-auto px-4 sm:px-6 pt-8 -mb-6">
          <div className="rounded-xl bg-[#FAF3E6] border border-[#E7D5B4] px-4 py-3 text-center text-[12px] text-[#6B5428]">
            Please sign in with <strong>WhatsApp OTP</strong> to complete your order (
            <strong>{cart.length}</strong> item{cart.length > 1 ? "s" : ""} ·{" "}
            <strong>{formatPrice(cartSubtotal)}</strong> saved in your bag).
          </div>
        </div>
        <WhatsAppAuthCard />
      </div>
    );
  }

  return (
    <section className="w-full bg-[#F8F5F0] py-12 lg:py-16">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-10">
        <div className="pb-5 border-b border-[#E5DDD3] flex items-center justify-between">
          <h1 className="font-serif text-[30px] uppercase tracking-[0.04em] text-[#211A16]">
            CHECKOUT
          </h1>
          <span className="inline-flex items-center gap-1.5 text-[11px] tracking-[0.12em] uppercase text-[#6B5F56]">
            <Lock className="w-3.5 h-3.5 text-[#A98B5E]" />
            Secure Checkout
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10"
        >
          {/* Customer & Shipping Details */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-[10px] bg-[#EAE3DA]/60 border border-[#E2D9CE] p-6 space-y-4">
              <h2 className="font-serif text-[18px] uppercase tracking-[0.06em] text-[#211A16]">
                1. CONTACT &amp; SHIPPING DETAILS
              </h2>

              {/* Saved Addresses Picker */}
              {savedAddresses.length > 0 && (
                <div className="space-y-2.5 pb-2 border-b border-[#D8CFC4]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#5C5148] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#A98B5E]" />
                      Select a Saved Address
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAddressId("new");
                        setLine1("");
                        setLine2("");
                        setCity("");
                        setStateName("");
                        setPostalCode("");
                      }}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#211A16] hover:text-[#A98B5E] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Use New Address
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {savedAddresses.map((addr) => {
                      const key = addr.id || addr.line1;
                      const isActive = selectedAddressId === key;
                      return (
                        <div
                          key={key}
                          role="button"
                          tabIndex={0}
                          onClick={() => applySavedAddress(addr)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              applySavedAddress(addr);
                            }
                          }}
                          className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            isActive
                              ? "bg-[#FFFFFF] border-[#211A16] ring-2 ring-[#211A16]/10 shadow-xs"
                              : "bg-[#FFFFFF]/75 border-[#D8CFC4] hover:border-[#211A16]/60"
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#211A16]">
                                {addr.label || addr.addressType || "Saved Address"}
                              </span>
                              {addr.isDefault ? (
                                <span className="px-2 py-0.5 rounded-full bg-[#211A16] text-[#F8F5F0] text-[8.5px] font-semibold uppercase tracking-[0.1em]">
                                  Default
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={savingNewAddress}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSetDefaultAddress(key);
                                  }}
                                  className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#A98B5E] hover:text-[#211A16] underline underline-offset-4 cursor-pointer disabled:opacity-50"
                                >
                                  Set as Default
                                </button>
                              )}
                            </div>
                            <p className="mt-1 text-[12px] text-[#3E352F] line-clamp-2">
                              {addr.line1}
                            </p>
                            <p className="text-[11.5px] text-[#6B5F56] mt-0.5">
                              {addr.city}, {addr.state} — {addr.postalCode}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    id="checkout-fullName"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearFieldError("fullName");
                    }}
                    placeholder="Enter your full name"
                    className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                      fieldErrors.fullName
                        ? "border-red-500 focus:border-red-600"
                        : "border-[#D8CFC4] focus:border-[#211A16]"
                    }`}
                  />
                  {fieldErrors.fullName && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      clearFieldError("phone");
                    }}
                    placeholder="+91 98765 43210"
                    className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                      fieldErrors.phone
                        ? "border-red-500 focus:border-red-600"
                        : "border-[#D8CFC4] focus:border-[#211A16]"
                    }`}
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  placeholder="Optional — for invoice copy"
                  className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                    fieldErrors.email
                      ? "border-red-500 focus:border-red-600"
                      : "border-[#D8CFC4] focus:border-[#211A16]"
                  }`}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                  Address Line 1 *
                </label>
                <input
                  id="checkout-line1"
                  value={line1}
                  onChange={(e) => {
                    setLine1(e.target.value);
                    clearFieldError("line1");
                  }}
                  placeholder="House/Flat no., Street, Locality"
                  className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                    fieldErrors.line1
                      ? "border-red-500 focus:border-red-600"
                      : "border-[#D8CFC4] focus:border-[#211A16]"
                  }`}
                />
                {fieldErrors.line1 && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {fieldErrors.line1}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                  Landmark / Apartment (Optional)
                </label>
                <input
                  value={line2}
                  onChange={(e) => setLine2(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    City *
                  </label>
                  <input
                    id="checkout-city"
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      clearFieldError("city");
                    }}
                    className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                      fieldErrors.city
                        ? "border-red-500 focus:border-red-600"
                        : "border-[#D8CFC4] focus:border-[#211A16]"
                    }`}
                  />
                  {fieldErrors.city && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {fieldErrors.city}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    State *
                  </label>
                  <input
                    id="checkout-stateName"
                    value={stateName}
                    onChange={(e) => {
                      setStateName(e.target.value);
                      clearFieldError("stateName");
                    }}
                    className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                      fieldErrors.stateName
                        ? "border-red-500 focus:border-red-600"
                        : "border-[#D8CFC4] focus:border-[#211A16]"
                    }`}
                  />
                  {fieldErrors.stateName && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {fieldErrors.stateName}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    PIN Code *
                  </label>
                  <input
                    id="checkout-postalCode"
                    maxLength={6}
                    value={postalCode}
                    onChange={(e) => {
                      setPostalCode(e.target.value.replace(/\D/g, ""));
                      clearFieldError("postalCode");
                    }}
                    placeholder="e.g. 673012"
                    className={`w-full px-3.5 py-2.5 bg-[#FFFFFF] border text-[13px] focus:outline-none transition-colors ${
                      fieldErrors.postalCode
                        ? "border-red-500 focus:border-red-600"
                        : "border-[#D8CFC4] focus:border-[#211A16]"
                    }`}
                  />
                  {fieldErrors.postalCode && (
                    <p className="mt-1 text-[11px] text-red-600">
                      {fieldErrors.postalCode}
                    </p>
                  )}
                </div>
              </div>

              {/* Address Type & Live PIN Serviceability Feedback */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  {(["Home", "Office", "Other"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setAddressType(t)}
                      className={`px-3 py-1 text-[10.5px] uppercase tracking-[0.1em] border cursor-pointer ${
                        addressType === t
                          ? "bg-[#211A16] text-[#F8F5F0] border-[#211A16]"
                          : "bg-[#FFFFFF] text-[#5B4F46] border-[#D8CFC4]"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {checkingPin && (
                  <span className="text-[11px] text-[#6B5F56]">Checking delivery PIN...</span>
                )}
                {serviceability && !checkingPin && (
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                      serviceability.serviceable ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    {serviceability.message}
                  </span>
                )}
              </div>

              {/* Save New Address to Account */}
              {user &&
                line1.trim() &&
                city.trim() &&
                stateName.trim() &&
                postalCode.trim().length === 6 &&
                !isCurrentAddressAlreadySaved && (
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD6CB]">
                    <span className="text-[11.5px] text-[#5C5148]">
                      Want to reuse this <strong>{addressType}</strong> address later?
                    </span>
                    <button
                      type="button"
                      disabled={savingNewAddress}
                      onClick={handleSaveNewAddress}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#211A16] text-[#F8F5F0] text-[10.5px] font-semibold uppercase tracking-[0.12em] hover:bg-[#342A24] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#A98B5E]" />
                      {savingNewAddress ? "Saving..." : "Save This Address"}
                    </button>
                  </div>
                )}

              {addressSavedMsg && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11.5px] text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  {addressSavedMsg}
                </div>
              )}

              {checkoutError && (
                <div className="flex items-center gap-2 rounded bg-red-50 border border-red-200 px-3.5 py-2.5 text-[12px] text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{checkoutError}</span>
                </div>
              )}
            </div>

            {/* Payment Method */}
            <div className="rounded-[10px] bg-[#EAE3DA]/60 border border-[#E2D9CE] p-6 space-y-4">
              <h2 className="font-serif text-[18px] uppercase tracking-[0.06em] text-[#211A16]">
                2. PAYMENT METHOD
              </h2>
              <div className="space-y-3">
                <label className="flex items-start gap-3 p-4 bg-[#FFFFFF] border border-[#D8CFC4] cursor-pointer">
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === "online"}
                    onChange={() => setPaymentMethod("online")}
                    className="mt-1 accent-[#211A16]"
                  />
                  <div>
                    <p className="text-[13px] font-medium text-[#211A16]">
                      UPI / Cards / NetBanking (Razorpay)
                    </p>
                    <p className="text-[11.5px] text-[#6B5F56]">
                      Pay securely via UPI, Credit/Debit Cards, or NetBanking powered by Razorpay.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-4 bg-[#FFFFFF] border border-[#D8CFC4] cursor-pointer">
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="mt-1 accent-[#211A16]"
                  />
                  <div>
                    <p className="text-[13px] font-medium text-[#211A16]">
                      Cash on Delivery (COD)
                    </p>
                    <p className="text-[11.5px] text-[#6B5F56]">
                      Pay in cash or UPI upon delivery anywhere in India.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Order Summary Sidebar */}
          <aside className="lg:col-span-5 rounded-[10px] bg-[#E2D9CE] border border-[#D8CFC4] p-6 h-fit space-y-5">
            <h2 className="font-serif text-[18px] uppercase tracking-[0.06em] text-[#211A16]">
              ORDER SUMMARY ({cart.length})
            </h2>

            <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={item.variantId} className="flex gap-3 items-center">
                  <div className="relative w-14 h-16 rounded-[4px] overflow-hidden bg-[#D5CBBF] shrink-0">
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-serif text-[13px] uppercase text-[#211A16] truncate">
                      {item.name}
                    </p>
                    <p className="text-[10.5px] text-[#6B5F56]">
                      Size {item.size} × {item.quantity}
                    </p>
                  </div>
                  <span className="text-[13px] font-medium text-[#211A16]">
                    {formatPrice(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#D8CFC4] space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value);
                    setCouponError("");
                  }}
                  placeholder="Enter promo code"
                  className="flex-1 px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] rounded-md text-[12px] uppercase focus:outline-none focus:border-[#211A16]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const code = couponCode.trim().toUpperCase();
                    if (!code) return;
                    setCouponError("");
                    const found = availableCoupons.find(
                      (c) => c.code.toUpperCase() === code
                    );
                    if (!found) {
                      setAppliedCode(null);
                      setCouponError(`Promo code "${code}" is invalid or expired.`);
                      return;
                    }
                    if (found.firstOrderBlocked) {
                      setAppliedCode(null);
                      setCouponError(`"${code}" is valid only on your first order.`);
                      return;
                    }
                    if (found.repeatCustomerBlocked) {
                      setAppliedCode(null);
                      setCouponError(
                        `"${code}" is exclusive to returning customers with a previous order.`
                      );
                      return;
                    }
                    if (found.productScopeBlocked) {
                      setAppliedCode(null);
                      setCouponError(
                        found.productScope === "selected"
                          ? `"${code}" is valid only on selected products.`
                          : `"${code}" is not applicable to the products in your cart.`
                      );
                      return;
                    }
                    if (!found.eligible) {
                      setAppliedCode(null);
                      setCouponError(
                        `"${code}" requires a minimum ${
                          found.productScope && found.productScope !== "all"
                            ? "eligible items "
                            : "order "
                        }amount of ${formatPrice(found.minOrder)}.`
                      );
                      return;
                    }
                    setAppliedCode(found.code);
                  }}
                  className="bg-[#211A16] text-[#F8F5F0] text-[10.5px] tracking-[0.14em] uppercase px-4 rounded-md cursor-pointer hover:bg-[#342A24]"
                >
                  APPLY
                </button>
              </div>

              {couponError && (
                <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                  {couponError}
                </p>
              )}

              {/* Applied Coupon Pill */}
              {couponObj && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11.5px] text-emerald-800">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <strong>{couponObj.code}</strong> applied — saving{" "}
                    <strong>{formatPrice(discount)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCode(null);
                      setCouponCode("");
                    }}
                    aria-label="Remove coupon"
                    className="text-emerald-700 hover:text-red-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Available Offers with 1-Click Apply (only show coupons applicable to this customer & cart) */}
              {availableCoupons.filter(
                (c) =>
                  !c.productScopeBlocked &&
                  !c.firstOrderBlocked &&
                  !c.repeatCustomerBlocked
              ).length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C5148] inline-flex items-center gap-1.5">
                    <Tag className="w-3 h-3 text-[#A98B5E]" />
                    Available Offers
                  </p>
                  <div className="space-y-2">
                    {availableCoupons
                      .filter(
                        (c) =>
                          !c.productScopeBlocked &&
                          !c.firstOrderBlocked &&
                          !c.repeatCustomerBlocked
                      )
                      .map((c) => {
                      const isApplied =
                        couponObj?.code.toUpperCase() === c.code.toUpperCase();
                      const remaining = Math.max(
                        0,
                        c.minOrder - c.eligibleSubtotal
                      );
                      return (
                        <div
                          key={c.code}
                          className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                            isApplied
                              ? "bg-[#FAF6F0] border-[#A98B5E]"
                              : "bg-[#FFFFFF]/85 border-[#D8CFC4]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2 py-0.5 rounded border border-dashed border-[#A98B5E] bg-[#FAF8F5] text-[10px] font-semibold tracking-[0.1em] uppercase text-[#211A16]">
                                {c.code}
                              </span>
                              <span className="text-[12px] font-semibold text-[#211A16]">
                                {c.type === "percentage"
                                  ? `${c.value}% OFF`
                                  : `${formatPrice(c.value)} OFF`}
                              </span>
                              {c.firstOrderOnly && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-semibold uppercase">
                                  1st Order Only
                                </span>
                              )}
                              {c.repeatCustomersOnly && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-800 text-[9px] font-semibold uppercase">
                                  Repeat Customers
                                </span>
                              )}
                              {c.productScope === "selected" && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[9px] font-semibold uppercase">
                                  Selected Products
                                </span>
                              )}
                              {c.productScope === "exclude" && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-700 text-[9px] font-semibold uppercase">
                                  Exclusions Apply
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[10.5px] text-[#6B5F56]">
                              {c.firstOrderBlocked
                                ? "Valid only on your first order"
                                : c.repeatCustomerBlocked
                                ? "Exclusive to returning customers with a previous order"
                                : c.productScopeBlocked
                                ? c.productScope === "selected"
                                  ? "Valid only on selected products"
                                  : "Not applicable to items in your cart"
                                : c.eligible
                                ? `Save ${formatPrice(c.savings)} on this order${
                                    c.productScope &&
                                    c.productScope !== "all" &&
                                    c.eligibleItemCount < cart.length
                                      ? ` (${c.eligibleItemCount} eligible item${
                                          c.eligibleItemCount === 1 ? "" : "s"
                                        })`
                                      : ""
                                  }`
                                : `Add ${formatPrice(remaining)} more${
                                    c.productScope && c.productScope !== "all"
                                      ? " of eligible items"
                                      : ""
                                  } to unlock (Min. ${formatPrice(c.minOrder)})`}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={!c.eligible}
                            onClick={() => {
                              if (isApplied) {
                                setAppliedCode(null);
                                setCouponCode("");
                              } else {
                                setCouponCode(c.code);
                                setAppliedCode(c.code);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-md text-[10px] font-semibold uppercase tracking-[0.12em] shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              isApplied
                                ? "bg-emerald-700 text-white hover:bg-emerald-800"
                                : "bg-[#211A16] text-[#F8F5F0] hover:bg-[#342A24]"
                            }`}
                          >
                            {isApplied ? "Applied" : "Apply"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Free Shipping Eligibility Indicator */}
            <div className="rounded-lg bg-[#FFFFFF]/90 border border-[#D8CFC4] px-3.5 py-2.5 space-y-1.5">
              <p className="text-[11px] text-[#211A16]">
                {shippingCost === 0 ? (
                  <span className="text-emerald-700 font-semibold">
                    ✓ Eligible for FREE Express Shipping across India!
                  </span>
                ) : (
                  <>
                    Add{" "}
                    <strong>
                      {formatPrice(Math.max(0, effectiveFreeThreshold - discountedSubtotal))}
                    </strong>{" "}
                    more to unlock <strong>FREE Shipping</strong>{" "}
                    <span className="text-[#6B5F56]">
                      (currently {formatPrice(shippingCost)})
                    </span>
                  </>
                )}
              </p>
              <div className="w-full h-1.5 rounded-full bg-[#EAE3DA] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    shippingCost === 0 ? "bg-emerald-600" : "bg-[#A98B5E]"
                  }`}
                  style={{
                    width: `${
                      effectiveFreeThreshold > 0
                        ? Math.min(
                            100,
                            Math.round((discountedSubtotal / effectiveFreeThreshold) * 100)
                          )
                        : 100
                    }%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[#D8CFC4] text-[13px]">
              <div className="flex justify-between text-[#4A403A]">
                <span>Subtotal</span>
                <span>{formatPrice(cartSubtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#211A16]">
                  <span>Discount</span>
                  <span>−{formatPrice(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#4A403A]">
                <span>Shipping</span>
                <span className="font-medium text-[#211A16]">FREE</span>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#D8CFC4] font-serif text-[20px] font-semibold text-[#211A16]">
                <span>Total</span>
                <span>{formatPrice(total)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase py-4 hover:bg-[#342A24] transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? "PLACING ORDER..." : `PLACE ORDER · ${formatPrice(total)}`}
            </button>
          </aside>
        </form>
      </div>
    </section>
  );
}
