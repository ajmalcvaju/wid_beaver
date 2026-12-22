"use client";

import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";

type ValidatableElement =
  | HTMLInputElement
  | HTMLTextAreaElement
  | HTMLSelectElement;

function getFriendlyFieldLabel(el: ValidatableElement): string {
  // 1. Explicit <label for="id">
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    const txt = label?.textContent?.replace(/\*/g, "").trim();
    if (txt) return txt;
  }

  // 2. Closest parent container containing a <label>
  const wrapper = el.closest("div, label");
  if (wrapper) {
    const label =
      wrapper.tagName === "LABEL" ? wrapper : wrapper.querySelector("label");
    const txt = label?.textContent?.replace(/\*/g, "").trim();
    if (txt && txt.length <= 42) return txt;
  }

  // 3. aria-label or placeholder
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria;

  if ("placeholder" in el && el.placeholder) {
    const clean = el.placeholder
      .replace(/^(enter|type|e\.g\.)\s+/i, "")
      .replace(/\.+$/, "")
      .trim();
    if (clean && clean.length <= 36) return clean;
  }

  return "";
}

function buildFriendlyMessage(el: ValidatableElement): string {
  const v = el.validity;
  const label = getFriendlyFieldLabel(el);

  if (v.valueMissing) {
    if (el instanceof HTMLInputElement && el.type === "checkbox") {
      return label
        ? `Please check "${label}" to continue.`
        : "Please check this box to continue.";
    }
    if (el instanceof HTMLSelectElement) {
      return label ? `Please select ${label}.` : "Please select an option.";
    }
    return label ? `Please enter ${label}.` : "Please fill in this required field.";
  }

  if (v.typeMismatch) {
    if (el instanceof HTMLInputElement && el.type === "email") {
      return "Please enter a valid email address.";
    }
    if (el instanceof HTMLInputElement && el.type === "url") {
      return "Please enter a valid website URL (starting with https://).";
    }
    return label ? `Please enter a valid ${label}.` : "Please enter a valid value.";
  }

  if (v.patternMismatch) {
    return label
      ? `Please check the format of ${label}.`
      : "Please match the requested format.";
  }

  if (v.tooShort) {
    return label
      ? `${label} is too short.`
      : "Please enter a few more characters.";
  }

  if (v.rangeUnderflow || v.rangeOverflow) {
    return label
      ? `Please enter a valid value for ${label}.`
      : el.validationMessage || "Value is out of range.";
  }

  return el.validationMessage || "Please check this field.";
}

/**
 * Intercepts native HTML5 `invalid` popups globally across the entire site
 * (Storefront + Admin) and replaces them with a sleek WildBeaver notification
 * banner + smooth focus & field highlight.
 */
export function GlobalFormValidation() {
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(
    null
  );
  const lastHandledAtRef = useRef(0);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const clearHighlight = (target: EventTarget | null) => {
      if (target instanceof HTMLElement && target.classList.contains("wb-field-invalid")) {
        target.classList.remove("wb-field-invalid");
      }
    };

    const handleInvalid = (e: Event) => {
      const target = e.target;
      if (
        !(target instanceof HTMLInputElement) &&
        !(target instanceof HTMLTextAreaElement) &&
        !(target instanceof HTMLSelectElement)
      ) {
        return;
      }

      // Suppress the browser's default orange/white tooltip popup everywhere
      e.preventDefault();

      // When a form has multiple invalid inputs, only focus & toast the first one per submit
      const now = Date.now();
      if (now - lastHandledAtRef.current < 80) return;
      lastHandledAtRef.current = now;

      // Highlight & focus the field smoothly
      target.classList.remove("wb-field-invalid");
      // Force reflow so the subtle shake replays if submitted again
      void target.offsetWidth;
      target.classList.add("wb-field-invalid");

      try {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }

      const message = buildFriendlyMessage(target);
      setNotice({ id: now, message });

      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setNotice(null);
      }, 3800);
    };

    const handleInput = (e: Event) => clearHighlight(e.target);

    document.addEventListener("invalid", handleInvalid, true);
    document.addEventListener("input", handleInput, true);
    document.addEventListener("change", handleInput, true);

    return () => {
      document.removeEventListener("invalid", handleInvalid, true);
      document.removeEventListener("input", handleInput, true);
      document.removeEventListener("change", handleInput, true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (!notice) return null;

  return (
    <div
      key={notice.id}
      role="alert"
      aria-live="assertive"
      className="fixed top-5 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md pointer-events-auto wb-anim-toast-in"
    >
      <div className="flex items-center gap-3 rounded-xl bg-[#14110F] text-[#F8F5F0] border border-[#C4A46E]/35 shadow-[0_18px_48px_rgba(0,0,0,0.28)] px-4 py-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#C4A46E]/15 text-[#E5CFA6]">
          <AlertCircle className="h-4 w-4" />
        </span>
        <p className="flex-1 text-xs sm:text-[13px] font-medium leading-snug text-[#F8F5F0]">
          {notice.message}
        </p>
        <button
          type="button"
          onClick={() => setNotice(null)}
          aria-label="Dismiss notification"
          className="p-1 text-white/50 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
