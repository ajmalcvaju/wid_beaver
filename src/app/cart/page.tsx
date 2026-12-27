"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Minus, Plus, Trash2, Tag } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { fetchOrders } from "@/lib/firebase/firestore";
import { formatPrice } from "@/lib/format";

export default function CartPage() {
  const { cart, cartSubtotal, updateQuantity, removeFromCart, coupons, user } = useStore();
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState("");
  const [hasPreviousOrders, setHasPreviousOrders] = useState(false);

  useEffect(() => {
    if (!user || user.role === "admin") {
      setHasPreviousOrders(false);
      return;
    }
    let active = true;
    fetchOrders(user.uid)
      .then((list) => {
        if (!active) return;
        const priorPurchased = list.some(
          (o) =>
            o.status !== "pending" &&
            o.status !== "cancelled" &&
            o.status !== "payment_failed"
        );
        setHasPreviousOrders(priorPurchased);
      })
      .catch(() => {
        if (active) setHasPreviousOrders(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const couponObj = appliedCoupon
    ? coupons.find(
        (c) => c.code.toUpperCase() === appliedCoupon.toUpperCase() && c.active
      )
    : null;

  const getEligibleSubtotal = (c: NonNullable<typeof couponObj>) => {
    const scope = c.productScope || "all";
    const ids = c.applicableProductIds || [];
    const eligibleItems =
      scope === "selected"
        ? cart.filter((item) => ids.includes(item.productId))
        : scope === "exclude"
        ? cart.filter((item) => !ids.includes(item.productId))
        : cart;
    return {
      eligibleItems,
      eligibleSubtotal: eligibleItems.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      ),
    };
  };

  const discount = (() => {
    if (!couponObj) return 0;
    const { eligibleItems, eligibleSubtotal } = getEligibleSubtotal(couponObj);
    if (eligibleItems.length === 0) return 0;
    if (couponObj.minOrderAmount && eligibleSubtotal < couponObj.minOrderAmount) {
      return 0;
    }
    const raw =
      couponObj.type === "percentage"
        ? Math.round((eligibleSubtotal * couponObj.value) / 100)
        : Math.min(eligibleSubtotal, couponObj.value);
    return couponObj.type === "percentage" && couponObj.maxDiscount
      ? Math.min(raw, couponObj.maxDiscount)
      : raw;
  })();

  const discountedSubtotal = Math.max(0, cartSubtotal - discount);
  const shippingCost = discountedSubtotal >= 1499 ? 0 : 50;
  const total = discountedSubtotal + shippingCost;

  function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    setCouponError("");
    const found = coupons.find(
      (c) => c.code.toUpperCase() === couponInput.trim().toUpperCase() && c.active
    );
    if (!found) {
      setCouponError("Invalid or inactive coupon code.");
      return;
    }
    if (found.expiresAt) {
      const dt = new Date(found.expiresAt);
      if (/^\d{4}-\d{2}-\d{2}$/.test(found.expiresAt)) {
        dt.setHours(23, 59, 59, 999);
      }
      if (dt.getTime() < Date.now()) {
        setCouponError("This coupon has expired.");
        return;
      }
    }
    const { eligibleItems, eligibleSubtotal } = getEligibleSubtotal(found);
    if (found.firstOrderOnly && hasPreviousOrders) {
      setCouponError(`"${found.code}" is valid only on your first order.`);
      return;
    }
    if (found.repeatCustomersOnly && !hasPreviousOrders) {
      setCouponError(
        `"${found.code}" is exclusive to returning customers with a previous order.`
      );
      return;
    }
    if (found.productScope && found.productScope !== "all" && eligibleItems.length === 0) {
      setCouponError(
        found.productScope === "selected"
          ? `"${found.code}" is valid only on selected products.`
          : `"${found.code}" is not applicable to the products in your bag.`
      );
      return;
    }
    if (found.minOrderAmount && eligibleSubtotal < found.minOrderAmount) {
      setCouponError(
        `Minimum order of ${formatPrice(found.minOrderAmount)} required on eligible items.`
      );
      return;
    }
    setAppliedCoupon(found.code);
  }

  return (
    <section className="w-full bg-[#F8F5F0] py-12 lg:py-16">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-10">
        <div className="pb-5 border-b border-[#E5DDD3]">
          <h1 className="font-serif text-[32px] uppercase tracking-[0.04em] text-[#211A16]">
            SHOPPING BAG
          </h1>
        </div>

        {cart.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-serif text-[24px] text-[#211A16]">
              Your shopping bag is currently empty.
            </p>
            <Link
              href="/shop"
              className="mt-6 inline-block bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-9 py-3.5"
            >
              CONTINUE SHOPPING
            </Link>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Cart Lines */}
            <div className="lg:col-span-8 space-y-5">
              {cart.map((item) => (
                <div
                  key={item.variantId}
                  className="flex gap-5 p-4 rounded-[10px] bg-[#EAE3DA]/70 border border-[#E2D9CE]"
                >
                  <Link
                    href={`/products/${item.slug}`}
                    className="relative w-24 h-28 rounded-[6px] overflow-hidden bg-[#E2D9CE] shrink-0"
                  >
                    <Image
                      src={item.image}
                      alt={item.name}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </Link>
                  <div className="flex-1 flex flex-col justify-between">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        <Link
                          href={`/products/${item.slug}`}
                          className="font-serif text-[16px] uppercase tracking-[0.06em] text-[#211A16]"
                        >
                          {item.name}
                        </Link>
                        <p className="text-[11px] uppercase tracking-[0.1em] text-[#6B5F56] mt-0.5">
                          Size {item.size} · {item.color} · SKU {item.sku}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.variantId)}
                        aria-label="Remove item"
                        className="text-[#6B5F56] hover:text-[#211A16] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-3">
                      <div className="inline-flex items-center border border-[#D8CFC4] bg-[#FFFFFF]">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.variantId, item.quantity - 1)
                          }
                          className="px-3 py-1.5 hover:bg-[#EAE3DA] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-3.5 text-[12px] font-medium">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.variantId, item.quantity + 1)
                          }
                          className="px-3 py-1.5 hover:bg-[#EAE3DA] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <span className="font-serif text-[15px] font-medium text-[#211A16]">
                        {formatPrice(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Summary */}
            <aside className="lg:col-span-4 rounded-[10px] bg-[#E2D9CE] border border-[#D8CFC4] p-6 h-fit space-y-5">
              <h2 className="font-serif text-[19px] uppercase tracking-[0.06em] text-[#211A16]">
                ORDER SUMMARY
              </h2>

              <form onSubmit={handleApplyCoupon} className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-3.5 h-3.5 text-[#6B5F56] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon (WILD10)"
                    className="w-full pl-8 pr-3 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[12px] text-[#211A16] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-[#211A16] text-[#F8F5F0] text-[10.5px] tracking-[0.14em] uppercase px-4 cursor-pointer"
                >
                  APPLY
                </button>
              </form>
              {couponError && (
                <p className="text-[11.5px] text-red-700">{couponError}</p>
              )}
              {appliedCoupon && (
                <p className="text-[11.5px] text-[#211A16]">
                  Applied <strong>{appliedCoupon}</strong> (−
                  {formatPrice(discount)})
                </p>
              )}

              {/* Free Shipping Eligibility Bar */}
              <div className="rounded-lg bg-[#FFFFFF] border border-[#D8CFC4] px-3.5 py-2.5 space-y-1.5">
                <p className="text-[11.5px] text-[#211A16]">
                  {discountedSubtotal >= 1499 ? (
                    <span className="text-emerald-700 font-semibold">
                      ✓ Eligible for FREE Express Shipping across India!
                    </span>
                  ) : (
                    <>
                      Add{" "}
                      <strong>{formatPrice(1499 - discountedSubtotal)}</strong>{" "}
                      more to unlock <strong>FREE Express Shipping</strong>
                    </>
                  )}
                </p>
                <div className="w-full h-1.5 rounded-full bg-[#EAE3DA] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      discountedSubtotal >= 1499 ? "bg-emerald-600" : "bg-[#A98B5E]"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((discountedSubtotal / 1499) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-3 border-t border-[#D8CFC4] text-[13px]">
                <div className="flex justify-between text-[#4A403A]">
                  <span>Subtotal</span>
                  <span>{formatPrice(cartSubtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-[#211A16]">
                    <span>Discount ({appliedCoupon})</span>
                    <span>−{formatPrice(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#4A403A]">
                  <span>Shipping (India)</span>
                  <span
                    className={`font-medium ${
                      shippingCost === 0 ? "text-emerald-700" : "text-[#211A16]"
                    }`}
                  >
                    {shippingCost === 0 ? "FREE" : formatPrice(shippingCost)}
                  </span>
                </div>
                <div className="flex justify-between pt-3 border-t border-[#D8CFC4] font-serif text-[18px] text-[#211A16] font-semibold">
                  <span>Total</span>
                  <span>{formatPrice(total)}</span>
                </div>
              </div>

              <Link
                href="/checkout"
                className="block w-full text-center bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase py-4 hover:bg-[#342A24] transition-colors"
              >
                PROCEED TO CHECKOUT
              </Link>
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
