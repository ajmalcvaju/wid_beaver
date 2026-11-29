"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PackageSearch, CheckCircle2, Truck } from "lucide-react";
import { fetchOrderByNumber, fetchOrders } from "@/lib/firebase/firestore";
import { useStore } from "@/context/StoreContext";
import { formatPrice } from "@/lib/format";
import type { Order, OrderStatus } from "@/types/ecommerce";

const TIMELINE_STEPS: { id: OrderStatus; label: string }[] = [
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "processing", label: "Processing" },
  { id: "packed", label: "Packed" },
  { id: "shipped", label: "Shipped" },
  { id: "out_for_delivery", label: "Out for Delivery" },
  { id: "delivered", label: "Delivered" },
];

function OrderProgressCard({ order }: { order: Order }) {
  const activeIdx = TIMELINE_STEPS.findIndex((s) => s.id === order.status);
  const isTerminalSpecial =
    order.status === "cancelled" ||
    order.status === "return_requested" ||
    order.status === "returned" ||
    order.status === "refunded";

  return (
    <div className="rounded-[10px] bg-[#EAE3DA] border border-[#D8CFC4] p-6 sm:p-7 space-y-5">
      <div className="flex flex-wrap justify-between gap-4 pb-4 border-b border-[#D8CFC4]">
        <div>
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B5F56]">
            Order ID · {new Date(order.createdAt).toLocaleDateString("en-IN")}
          </p>
          <p className="font-serif text-[20px] text-[#211A16]">
            {order.orderNumber}
          </p>
          <p className="text-[12px] text-[#4A403A] mt-1">
            {order.items
              .map((i) => `${i.name} (${i.size}) × ${i.quantity}`)
              .join(", ")}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B5F56]">
            Total · Payment: {order.paymentStatus.replace(/_/g, " ")}
          </p>
          <p className="font-serif text-[19px] text-[#211A16]">
            {formatPrice(order.total)}
          </p>
          <span className="mt-1 inline-block px-2.5 py-0.5 bg-[#211A16] text-[#F8F5F0] text-[10px] tracking-[0.12em] uppercase">
            {order.status.replace(/_/g, " ")}
          </span>
        </div>
      </div>

      {isTerminalSpecial ? (
        <div className="p-3.5 rounded-[8px] bg-[#F8F5F0] border border-[#D8CFC4] text-[12.5px] text-[#211A16]">
          Current Status:{" "}
          <strong className="uppercase">{order.status.replace(/_/g, " ")}</strong>
        </div>
      ) : (
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 text-center">
          {TIMELINE_STEPS.map((step, i) => {
            const done = i <= activeIdx;
            return (
              <div key={step.id} className="flex flex-col items-center">
                <CheckCircle2
                  className={`w-5 h-5 ${
                    done ? "text-[#211A16]" : "text-[#C5BBB0]"
                  }`}
                />
                <span
                  className={`mt-1.5 text-[9px] tracking-[0.08em] uppercase ${
                    done ? "text-[#211A16] font-semibold" : "text-[#8A8077]"
                  }`}
                >
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {(order.trackingNumber || order.shippingCarrier || order.estimatedDeliveryDate) && (
        <div className="pt-3 border-t border-[#D8CFC4] flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-[#4A403A]">
          {order.shippingCarrier && (
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#A98B5E]" />
              Carrier: <strong>{order.shippingCarrier}</strong>
            </span>
          )}
          {order.trackingNumber && (
            <span>
              Tracking ID: <strong>{order.trackingNumber}</strong>
            </span>
          )}
          {order.estimatedDeliveryDate && (
            <span>
              Est. Delivery: <strong>{order.estimatedDeliveryDate}</strong>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function TrackOrderInner() {
  const { user } = useStore();
  const searchParams = useSearchParams();
  const [orderInput, setOrderInput] = useState(searchParams.get("order") || "");
  const [lookedUpOrder, setLookedUpOrder] = useState<Order | null>(null);
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [searched, setSearched] = useState(false);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    if (user) {
      fetchOrders(user.uid).then(setMyOrders);
    }
  }, [user]);

  async function lookup(code: string) {
    if (!code.trim()) return;
    setAccessError("");
    const found = await fetchOrderByNumber(code);
    if (
      found &&
      user &&
      user.role !== "admin" &&
      found.userId &&
      found.userId !== user.uid
    ) {
      setLookedUpOrder(null);
      setAccessError("You can only track orders belonging to your own account.");
      setSearched(true);
      return;
    }
    setLookedUpOrder(found);
    setSearched(true);
  }

  useEffect(() => {
    const initial = searchParams.get("order");
    if (initial) {
      lookup(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, user?.uid]);

  return (
    <section className="w-full bg-[#F8F5F0] py-14 lg:py-20">
      <div className="max-w-[840px] mx-auto px-6 space-y-10">
        <div className="text-center">
          <PackageSearch className="w-8 h-8 text-[#A98B5E] mx-auto stroke-[1.5]" />
          <h1 className="mt-3 font-serif text-[32px] uppercase tracking-[0.04em] text-[#211A16]">
            TRACK YOUR ORDER
          </h1>
          <p className="mt-2 text-[13px] text-[#6B5F56]">
            {user
              ? "View live delivery status for all your WildBeaver orders or search by order ID."
              : "Sign in with WhatsApp OTP to see all your orders, or enter your order ID below."}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookup(orderInput);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            required
            value={orderInput}
            onChange={(e) => setOrderInput(e.target.value)}
            placeholder="Enter Order Number (e.g. WB-2026-XXXX)"
            className="flex-1 px-4 py-3.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px] text-[#211A16] focus:outline-none focus:border-[#211A16]"
          />
          <button
            type="submit"
            className="bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-8 py-3.5 cursor-pointer hover:bg-[#342A24]"
          >
            TRACK ORDER
          </button>
        </form>

        {accessError && (
          <div className="p-5 rounded-[10px] bg-red-50 border border-red-200 text-center text-[13px] text-red-700">
            {accessError}
          </div>
        )}

        {searched && !lookedUpOrder && !accessError && (
          <div className="p-6 rounded-[10px] bg-[#EAE3DA] border border-[#D8CFC4] text-center text-[13px] text-[#6B5F56]">
            No order found matching{" "}
            <strong className="text-[#211A16]">{orderInput}</strong>.
          </div>
        )}

        {lookedUpOrder && <OrderProgressCard order={lookedUpOrder} />}

        {/* Signed-in Customer's Own Orders */}
        {user ? (
          <div className="space-y-4 pt-4 border-t border-[#E5DDD3]">
            <h2 className="font-serif text-[22px] uppercase text-[#211A16]">
              YOUR ORDERS ({myOrders.length})
            </h2>
            {myOrders.length === 0 ? (
              <p className="text-[13px] text-[#6B5F56]">
                You haven&apos;t placed any orders yet.
              </p>
            ) : (
              myOrders.map((o) => <OrderProgressCard key={o.id} order={o} />)
            )}
          </div>
        ) : (
          <div className="text-center pt-4">
            <Link
              href="/account"
              className="inline-block border border-[#211A16] px-7 py-3 text-[11px] tracking-[0.15em] uppercase text-[#211A16] hover:bg-[#211A16] hover:text-white transition-colors"
            >
              SIGN IN WITH WHATSAPP OTP TO VIEW ALL ORDERS
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-[13px]">Loading...</div>
      }
    >
      <TrackOrderInner />
    </Suspense>
  );
}
