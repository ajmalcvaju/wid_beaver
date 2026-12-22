"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { X, Plus, Minus, Trash2, ShoppingBag } from "lucide-react";
import { useStore } from "@/context/StoreContext";
import { formatPrice } from "@/lib/format";

export function CartDrawer() {
  const {
    cart,
    cartSubtotal,
    isCartOpen,
    closeCart,
    updateQuantity,
    removeFromCart,
    user,
  } = useStore();

  if (!isCartOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-[#211A16]/55 backdrop-blur-[1px]"
        onClick={closeCart}
      />
      <aside className="relative w-full max-w-[420px] bg-[#F8F5F0] h-full shadow-2xl flex flex-col border-l border-[#E5DDD3]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5DDD3] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 stroke-[1.5] text-[#211A16]" />
            <h2 className="font-serif text-[18px] tracking-[0.06em] uppercase text-[#211A16]">
              YOUR BAG
            </h2>
          </div>
          <button
            type="button"
            onClick={closeCart}
            aria-label="Close bag"
            className="p-1 text-[#211A16] hover:text-[#A98B5E] cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[1.5]" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="font-serif text-[20px] text-[#211A16]">
                Your bag is empty
              </p>
              <p className="mt-2 text-[13px] text-[#6B5F56] max-w-[240px]">
                Explore our heavyweight 240 GSM monochrome tees crafted to last.
              </p>
              <Link
                href="/shop"
                onClick={closeCart}
                className="mt-6 bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.15em] uppercase px-8 py-3.5 hover:bg-[#342A24] transition-colors"
              >
                SHOP NOW
              </Link>
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.variantId}
                className="flex gap-4 pb-5 border-b border-[#E5DDD3]"
              >
                <Link
                  href={`/products/${item.slug}`}
                  onClick={closeCart}
                  className="relative w-20 h-24 rounded-[6px] overflow-hidden bg-[#E2D9CE] shrink-0"
                >
                  <Image
                    src={item.image}
                    alt={item.name}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/products/${item.slug}`}
                        onClick={closeCart}
                        className="font-serif text-[14px] tracking-[0.06em] uppercase text-[#211A16] hover:text-[#A98B5E]"
                      >
                        {item.name}
                      </Link>
                      <p className="text-[10px] tracking-[0.1em] uppercase text-[#6B5F56] mt-0.5">
                        Size {item.size} · {item.color}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.variantId)}
                      aria-label={`Remove ${item.name}`}
                      className="text-[#6B5F56] hover:text-[#211A16] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 stroke-[1.5]" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#D8CFC4] bg-[#FFFFFF]">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.variantId, item.quantity - 1)
                        }
                        aria-label="Decrease quantity"
                        className="px-2.5 py-1.5 text-[#211A16] hover:bg-[#EAE3DA] cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-3 text-[12px] font-medium text-[#211A16]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.variantId, item.quantity + 1)
                        }
                        aria-label="Increase quantity"
                        className="px-2.5 py-1.5 text-[#211A16] hover:bg-[#EAE3DA] cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-[13px] font-medium text-[#211A16]">
                      {formatPrice(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="px-6 py-5 border-t border-[#E5DDD3] bg-[#EAE3DA]/60 space-y-4">
            <div className="flex items-center justify-between text-[13px]">
              <span className="uppercase tracking-[0.1em] text-[#6B5F56] text-[11px]">
                Subtotal
              </span>
              <span className="font-serif text-[17px] text-[#211A16] font-semibold">
                {formatPrice(cartSubtotal)}
              </span>
            </div>
            {/* Free Shipping Eligibility Progress Bar */}
            <div className="rounded-lg bg-[#FFFFFF] border border-[#DFD6CB] px-3.5 py-2.5 space-y-1.5">
              <p className="text-[11px] text-[#211A16]">
                {cartSubtotal >= 1499 ? (
                  <span className="text-emerald-700 font-semibold">
                    ✓ Congrats! You&apos;ve unlocked FREE Express Shipping!
                  </span>
                ) : (
                  <>
                    Add <strong>{formatPrice(1499 - cartSubtotal)}</strong> more to
                    unlock <strong>FREE Express Shipping</strong>{" "}
                    <span className="text-[#6B5F56]">(₹50 below ₹1,499)</span>
                  </>
                )}
              </p>
              <div className="w-full h-1.5 rounded-full bg-[#EAE3DA] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    cartSubtotal >= 1499 ? "bg-emerald-600" : "bg-[#A98B5E]"
                  }`}
                  style={{
                    width: `${Math.min(100, Math.round((cartSubtotal / 1499) * 100))}%`,
                  }}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              <Link
                href="/checkout"
                onClick={closeCart}
                className="w-full text-center bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.15em] uppercase py-3.5 hover:bg-[#342A24] transition-colors"
              >
                {user && user.role !== "admin"
                  ? "PROCEED TO CHECKOUT"
                  : "SIGN IN TO CHECKOUT"}
              </Link>
              <Link
                href="/cart"
                onClick={closeCart}
                className="w-full text-center bg-[#FFFFFF] text-[#211A16] border border-[#D8CFC4] text-[11px] tracking-[0.15em] uppercase py-3 hover:border-[#211A16] transition-colors"
              >
                VIEW FULL BAG
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
