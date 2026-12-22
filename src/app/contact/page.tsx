"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Mail,
  MapPin,
  CheckCircle2,
  MessageCircle,
  Clock,
  Truck,
  RotateCcw,
  HelpCircle,
  ArrowUpRight,
  Copy,
  Check,
  Send,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { submitContactMessage } from "@/lib/firebase/firestore";

const TOPICS = [
  "Order & Tracking",
  "Sizing & Fit",
  "Returns / Exchange",
  "Bulk / Custom Orders",
  "General Enquiry",
] as const;

const WHATSAPP_NUMBER = "919947366977";
const WHATSAPP_DISPLAY = "+91 99473 66977";

export default function ContactPage() {
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>("Order & Tracking");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    message?: string;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (!name.trim() || name.trim().length < 2) {
      nextErrors.name = "Please enter your name.";
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!message.trim() || message.trim().length < 8) {
      nextErrors.message = "Please share a few details about how we can help.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const headerParts = [`[${topic}]`];
      if (orderNumber.trim()) headerParts.push(`Order: ${orderNumber.trim()}`);
      if (phone.trim()) headerParts.push(`Phone: ${phone.trim()}`);
      const fullMessage = `${headerParts.join(" · ")}\n${message.trim()}`;

      await submitContactMessage(name.trim(), email.trim(), fullMessage);
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyEmail() {
    navigator.clipboard?.writeText(SITE_CONFIG.email).catch(() => {});
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  }

  return (
    <section className="w-full bg-[#F8F5F0] py-12 lg:py-20">
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8 space-y-12">
        {/* Editorial Page Header */}
        <div className="max-w-[680px]">
          <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#A98B5E]">
            GET IN TOUCH
          </p>
          <h1 className="mt-2 font-serif text-[34px] sm:text-[44px] uppercase tracking-[0.03em] text-[#211A16] leading-[1.1]">
            CONTACT WILDBEAVER
          </h1>
          <p className="mt-3 text-[14px] leading-[1.75] text-[#5B4F46]">
            Questions about heavyweight cotton sizing, an existing shipment, bulk team tees, or exchanges? Reach our Kozhikode studio team directly on WhatsApp or drop us a message below.
          </p>
        </div>

        {/* Quick Self-Service Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[
            {
              title: "Track Your Order",
              desc: "Live courier & AWB delivery status",
              href: "/track-order",
              icon: Truck,
            },
            {
              title: "Returns & Exchanges",
              desc: "3-day hassle-free size exchanges",
              href: "/faq#returns",
              icon: RotateCcw,
            },
            {
              title: "Sizing & Fabric FAQs",
              desc: "240 GSM cotton care & fit guide",
              href: "/faq",
              icon: HelpCircle,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                href={item.href}
                className="group rounded-xl bg-[#FFFFFF] border border-[#E5DDD3] px-5 py-4 flex items-center justify-between gap-3 hover:border-[#A98B5E] transition-all shadow-[0_2px_10px_rgba(33,26,22,0.03)]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-10 h-10 rounded-lg bg-[#FAF5EC] border border-[#EAE0D0] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#A98B5E]" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#211A16] truncate">
                      {item.title}
                    </p>
                    <p className="text-[11.5px] text-[#6B5F56] truncate">
                      {item.desc}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#8A7D72] group-hover:text-[#211A16] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
              </Link>
            );
          })}
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Direct Channels & Studio Details */}
          <div className="lg:col-span-5 space-y-4">
            {/* WhatsApp Priority Support Card */}
            <div className="rounded-2xl bg-[#211A16] text-[#F8F5F0] p-6 space-y-4 shadow-[0_12px_32px_rgba(33,26,22,0.12)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#D8B986]">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Fastest Response
                </span>
                <MessageCircle className="w-5 h-5 text-[#A98B5E]" />
              </div>
              <div>
                <h2 className="font-serif text-[21px] uppercase tracking-[0.04em]">
                  WhatsApp Concierge
                </h2>
                <p className="mt-1 text-[12.5px] text-[#CFC4B8] leading-[1.6]">
                  Chat directly with our support team for instant sizing advice, order help, or bulk pricing.
                </p>
              </div>
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  "Hi WildBeaver team, I have a question regarding "
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#F8F5F0] text-[#211A16] text-[11px] font-semibold uppercase tracking-[0.15em] py-3.5 hover:bg-[#EAE3DA] transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                Chat on WhatsApp · {WHATSAPP_DISPLAY}
              </a>
            </div>

            {/* Email & Business Details Card */}
            <div className="rounded-2xl bg-[#FFFFFF] border border-[#E5DDD3] p-6 space-y-5 shadow-[0_2px_12px_rgba(33,26,22,0.03)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-9 h-9 rounded-lg bg-[#FAF5EC] border border-[#EAE0D0] flex items-center justify-center shrink-0 mt-0.5">
                    <Mail className="w-4 h-4 text-[#A98B5E]" />
                  </span>
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A6E65]">
                      Email Support
                    </p>
                    <a
                      href={`mailto:${SITE_CONFIG.email}`}
                      className="text-[14px] font-medium text-[#211A16] hover:text-[#A98B5E] transition-colors"
                    >
                      {SITE_CONFIG.email}
                    </a>
                    <p className="text-[11.5px] text-[#7A6E65] mt-0.5">
                      Replies within 12–24 business hours
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5DDD3] text-[10.5px] font-medium text-[#5B4F46] hover:border-[#211A16] hover:text-[#211A16] cursor-pointer transition-colors"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-700" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </button>
              </div>

              <div className="h-px bg-[#EFE8DF]" />

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#FAF5EC] border border-[#EAE0D0] flex items-center justify-center shrink-0 mt-0.5">
                  <Clock className="w-4 h-4 text-[#A98B5E]" />
                </span>
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A6E65]">
                    Support &amp; Dispatch Hours
                  </p>
                  <p className="text-[13.5px] font-medium text-[#211A16]">
                    Monday – Saturday · 10:00 AM – 7:00 PM IST
                  </p>
                  <p className="text-[11.5px] text-[#7A6E65] mt-0.5">
                    Orders dispatch from Kerala within 24–48 hrs across India
                  </p>
                </div>
              </div>

              <div className="h-px bg-[#EFE8DF]" />

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-lg bg-[#FAF5EC] border border-[#EAE0D0] flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-4 h-4 text-[#A98B5E]" />
                </span>
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A6E65]">
                    Studio &amp; Registered Office
                  </p>
                  <p className="text-[13px] font-semibold text-[#211A16] mt-0.5">
                    BV&amp;J CO. (WildBeaver Apparel)
                  </p>
                  <p className="text-[12.5px] leading-[1.6] text-[#5B4F46] mt-0.5">
                    1st Floor, Kolakkattil Building, Parambil Bazar,
                    <br />
                    Poloor West, Kozhikode, Kerala – 673012
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-mono text-[#7A6E65]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#A98B5E]" />
                    GSTIN: 32ABHFB8691E1ZE
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Contact Form */}
          <div className="lg:col-span-7 rounded-2xl bg-[#FFFFFF] border border-[#E5DDD3] p-6 sm:p-8 shadow-[0_6px_28px_rgba(33,26,22,0.05)]">
            {sent ? (
              <div className="py-12 px-4 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7 text-emerald-700" />
                </div>
                <div>
                  <h2 className="font-serif text-[26px] uppercase text-[#211A16]">
                    Message Received
                  </h2>
                  <p className="mt-2 text-[13.5px] text-[#5B4F46] max-w-[420px] mx-auto leading-[1.65]">
                    Thank you, <strong>{name}</strong>. Our team has received your{" "}
                    <strong>{topic}</strong> enquiry and will reply shortly at{" "}
                    <strong>{email}</strong>.
                  </p>
                </div>
                <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setMessage("");
                      setOrderNumber("");
                    }}
                    className="px-6 py-3 rounded-xl border border-[#D8CFC4] text-[11px] font-semibold uppercase tracking-[0.14em] text-[#211A16] hover:border-[#211A16] cursor-pointer transition-colors"
                  >
                    Send Another Message
                  </button>
                  <Link
                    href="/shop"
                    className="px-6 py-3 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-[#342A24] transition-colors"
                  >
                    Continue Shopping
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div>
                  <h2 className="font-serif text-[22px] uppercase tracking-[0.04em] text-[#211A16]">
                    Send Us a Message
                  </h2>
                  <p className="text-[12.5px] text-[#6B5F56] mt-0.5">
                    Select a topic and fill in the details below — we read every message personally.
                  </p>
                </div>

                {/* Topic Selector Pills */}
                <div>
                  <label className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#6B5F56] mb-2">
                    What can we help you with?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {TOPICS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopic(t)}
                        className={`px-3.5 py-2 rounded-lg text-[11.5px] font-medium border transition-colors cursor-pointer ${
                          topic === t
                            ? "bg-[#211A16] text-[#F8F5F0] border-[#211A16]"
                            : "bg-[#FAF8F5] text-[#4A403A] border-[#E2D9CE] hover:border-[#A98B5E]"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#6B5F56] mb-1.5">
                      Your Name *
                    </label>
                    <input
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                      }}
                      placeholder="Enter your full name"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border text-[13px] text-[#211A16] focus:outline-none focus:bg-white transition-colors ${
                        errors.name
                          ? "border-red-500 focus:border-red-600"
                          : "border-[#DFD6CB] focus:border-[#211A16]"
                      }`}
                    />
                    {errors.name && (
                      <p className="mt-1 text-[11px] text-red-600">{errors.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#6B5F56] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                      }}
                      placeholder="you@example.com"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border text-[13px] text-[#211A16] focus:outline-none focus:bg-white transition-colors ${
                        errors.email
                          ? "border-red-500 focus:border-red-600"
                          : "border-[#DFD6CB] focus:border-[#211A16]"
                      }`}
                    />
                    {errors.email && (
                      <p className="mt-1 text-[11px] text-red-600">{errors.email}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#6B5F56] mb-1.5">
                      Phone / WhatsApp (Optional)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] text-[#211A16] focus:outline-none focus:bg-white focus:border-[#211A16] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#6B5F56] mb-1.5">
                      Order Number (Optional)
                    </label>
                    <input
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. WB-2026-1042"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border border-[#DFD6CB] text-[13px] font-mono uppercase text-[#211A16] focus:outline-none focus:bg-white focus:border-[#211A16] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#6B5F56] mb-1.5">
                    Message *
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (errors.message) setErrors((p) => ({ ...p, message: undefined }));
                    }}
                    placeholder="Tell us how we can help you..."
                    className={`w-full px-3.5 py-2.5 rounded-lg bg-[#FAF8F5] border text-[13px] text-[#211A16] focus:outline-none focus:bg-white transition-colors resize-none ${
                      errors.message
                        ? "border-red-500 focus:border-red-600"
                        : "border-[#DFD6CB] focus:border-[#211A16]"
                    }`}
                  />
                  {errors.message && (
                    <p className="mt-1 text-[11px] text-red-600">{errors.message}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#211A16] text-[#F8F5F0] text-[11.5px] font-semibold tracking-[0.16em] uppercase py-4 cursor-pointer hover:bg-[#342A24] transition-colors disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#A98B5E]" />
                      Sending Message...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 text-[#A98B5E]" />
                      Send Message
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
