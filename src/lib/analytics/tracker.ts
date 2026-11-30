"use client";

/**
 * Privacy-conscious analytics & conversion tracking for GA4, GTM, and Meta Pixel
 * with consistent event_id generation for browser + server (Meta CAPI) deduplication.
 */

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
    dataLayer?: Array<Record<string, unknown>>;
  }
}

export function generateEventId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function trackCommerceEvent(
  eventName:
    | "view_item"
    | "add_to_cart"
    | "remove_from_cart"
    | "add_to_wishlist"
    | "search"
    | "begin_checkout"
    | "purchase",
  payload: Record<string, unknown>,
  eventId?: string
) {
  if (typeof window === "undefined") return;
  const eid = eventId || generateEventId(eventName);

  // Google Analytics 4
  if (typeof window.gtag === "function") {
    window.gtag("event", eventName, { ...payload, event_id: eid });
  }

  // Google Tag Manager dataLayer
  if (Array.isArray(window.dataLayer)) {
    window.dataLayer.push({ event: eventName, event_id: eid, ecommerce: payload });
  }

  // Meta Pixel (with eventID for CAPI deduplication)
  if (typeof window.fbq === "function") {
    const fbMap: Record<string, string> = {
      view_item: "ViewContent",
      add_to_cart: "AddToCart",
      add_to_wishlist: "AddToWishlist",
      search: "Search",
      begin_checkout: "InitiateCheckout",
      purchase: "Purchase",
    };
    const fbEvent = fbMap[eventName];
    if (fbEvent) {
      window.fbq("track", fbEvent, payload, { eventID: eid });
    }
  }
}
