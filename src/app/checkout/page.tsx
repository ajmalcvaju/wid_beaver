"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, Lock } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { createOrder } from "@/lib/firebase/firestore";
import { createPaymentRecord } from "@/lib/firebase/payments";
import { formatPrice } from "@/lib/format";
import type { Order } from "@/types/ecommerce";

export default function CheckoutPage() {
  const { cart, cartSubtotal, clearCart, user, coupons, settings } = useStore();
  const [fullName, setFullName] = useState(user?.displayName || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "online">(
    settings.codEnabled ? "cod" : "online"
  );
  const [couponCode, setCouponCode] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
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
  const total = Math.max(0, cartSubtotal - discount);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (cart.length === 0) return;
    if (user?.accountStatus === "blocked") return;
    setSubmitting(true);

    const orderNumber = `WB-${new Date().getFullYear()}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    const now = new Date().toISOString();
    const orderId = `ord-${Date.now()}`;
    const txnId = `TXN-${Date.now()}`;
    const isOnlinePaid = paymentMethod === "online";

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      userId: user?.uid || "guest",
      items: cart,
      shippingAddress: {
        fullName,
        email,
        phone,
        line1,
        line2,
        city,
        state: stateName,
        postalCode,
        country: "India",
      },
      subtotal: cartSubtotal,
      discount,
      couponCode: appliedCode || undefined,
      shippingCost: 0,
      tax: 0,
      total,
      amountPaid: isOnlinePaid ? total : 0,
      amountPending: isOnlinePaid ? 0 : total,
      refundAmount: 0,
      paymentMethod,
      paymentGateway: isOnlinePaid ? "Online Checkout" : "Cash on Delivery",
      paymentTransactionId: txnId,
      paymentDate: now,
      paymentStatus: isOnlinePaid ? "successful" : "pending",
      status: "confirmed",
      statusHistory: [
        {
          previousStatus: "none",
          newStatus: "confirmed",
          changedBy: "system",
          changedAt: now,
          remarks: "Order placed at checkout",
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    try {
      await createOrder(newOrder);
      await createPaymentRecord({
        id: `pay-${Date.now()}`,
        paymentId: `pay-${Date.now()}`,
        orderId,
        orderNumber,
        customerId: user?.uid || "guest",
        customerName: fullName,
        customerPhone: phone,
        transactionId: txnId,
        gatewayReference: txnId,
        paymentMethod,
        paymentGateway: isOnlinePaid ? "Online Checkout" : "Cash on Delivery",
        amount: total,
        amountPaid: isOnlinePaid ? total : 0,
        refundAmount: 0,
        currency: "INR",
        paymentStatus: isOnlinePaid ? "successful" : "pending",
        paymentDate: now,
        createdAt: now,
        updatedAt: now,
      });
      clearCart();
      setConfirmedOrder(newOrder);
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
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href={`/track-order?order=${confirmedOrder.orderNumber}`}
              className="bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5"
            >
              TRACK ORDER
            </Link>
            <Link
              href="/shop"
              className="bg-[#FFFFFF] border border-[#211A16] text-[#211A16] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5"
            >
              CONTINUE SHOPPING
            </Link>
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
                  Email Address *
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] focus:outline-none focus:border-[#211A16]"
                  />
                </div>
              </div>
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
                      UPI / Cards / NetBanking (Razorpay / Stripe Ready)
                    </p>
                    <p className="text-[11.5px] text-[#6B5F56]">
                      Instant encrypted payment gateway integration ready.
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
