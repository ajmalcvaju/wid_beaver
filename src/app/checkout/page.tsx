"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Lock, Truck, FileText, AlertCircle } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  checkPinServiceabilityClient,
  placeServerVerifiedOrder,
} from "@/lib/firebase/commerce";
import { openGstInvoicePrintView } from "@/lib/invoices/gstInvoice";
import { trackCommerceEvent } from "@/lib/analytics/tracker";
import { formatPrice } from "@/lib/format";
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
  const { cart, cartSubtotal, clearCart, user, coupons, settings } = useStore();
  const [fullName, setFullName] = useState(user?.displayName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [line1, setLine1] = useState(user?.addressLine || "");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState(user?.city || "");
  const [stateName, setStateName] = useState(user?.state || "");
  const [postalCode, setPostalCode] = useState(user?.pinCode || "");
  const [addressType, setAddressType] = useState<"Home" | "Office" | "Other">("Home");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "online">(
    settings.codEnabled ? "cod" : "online"
  );
  const [couponCode, setCouponCode] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [serviceability, setServiceability] = useState<ServiceabilityResult | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [idempotencyKey] = useState(() => `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const couponObj = appliedCode
    ? coupons.find(
        (c) => c.code.toUpperCase() === appliedCode.toUpperCase() && c.active
      )
    : null;
  const discount = couponObj
    ? couponObj.type === "percentage"
      ? Math.round((cartSubtotal * couponObj.value) / 100)
      : couponObj.value
    : 0;
  const shippingCost = serviceability?.serviceable
    ? serviceability.shippingCharge
    : cartSubtotal - discount >= (settings.freeShippingThreshold ?? 999)
      ? 0
      : (settings.flatShippingRate ?? 99);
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

    const cleanPin = postalCode.replace(/\D/g, "");
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setCheckoutError("Please enter a valid 6-digit Indian PIN code.");
      return;
    }
    if (serviceability && !serviceability.serviceable) {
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
        // 1. Create server-side Razorpay Order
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
          }),
        });
        const createRaw = await createRes.text();
        let createData: {
          razorpayOrderId?: string;
          amount?: number;
          currency?: string;
          keyId?: string;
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

        // 4. Cryptographically verify Razorpay signature on the server
        const verifyRes = await fetch("/api/payments/razorpay/verify/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(paymentResult),
        });
        const verifyRaw = await verifyRes.text();
        let verifyData: { verified?: boolean; error?: string } = {};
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
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10"
        >
          {/* Customer & Shipping Details */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-[10px] bg-[#EAE3DA]/60 border border-[#E2D9CE] p-6 space-y-4">
              <h2 className="font-serif text-[18px] uppercase tracking-[0.06em] text-[#211A16]">
                1. CONTACT &amp; SHIPPING DETAILS
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                  Email Address (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional — for invoice copy"
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                />
              </div>

              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                  Address Line 1 *
                </label>
                <input
                  required
                  value={line1}
                  onChange={(e) => setLine1(e.target.value)}
                  placeholder="House/Flat no., Street, Locality"
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                />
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
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    State *
                  </label>
                  <input
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1.5">
                    PIN Code *
                  </label>
                  <input
                    required
                    maxLength={6}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="e.g. 673012"
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                  />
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

            <div className="flex gap-2 pt-3 border-t border-[#D8CFC4]">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Promo code (WILD10)"
                className="flex-1 px-3 py-2 bg-[#FFFFFF] border border-[#D8CFC4] text-[12px]"
              />
              <button
                type="button"
                onClick={() => setAppliedCode(couponCode.trim())}
                className="bg-[#211A16] text-[#F8F5F0] text-[10.5px] tracking-[0.14em] uppercase px-4 cursor-pointer"
              >
                APPLY
              </button>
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
