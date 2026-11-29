"use client";

import React, { useState } from "react";
import { Mail, MapPin, CheckCircle2 } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { submitContactMessage } from "@/lib/firebase/firestore";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitContactMessage(name.trim(), email.trim(), message.trim());
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="w-full bg-[#F8F5F0] py-14 lg:py-20">
      <div className="max-w-[960px] mx-auto px-6 sm:px-10 grid grid-cols-1 md:grid-cols-12 gap-10">
        <div className="md:col-span-5 space-y-5">
          <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56]">
            GET IN TOUCH
          </p>
          <h1 className="font-serif text-[34px] uppercase text-[#211A16] leading-tight">
            CONTACT WILDBEAVER
          </h1>
          <p className="text-[13.5px] leading-[1.7] text-[#4A403A]">
            Questions about sizing, bulk orders, or an existing shipment? Reach out and our team will reply within 24 hours.
          </p>
          <div className="pt-3 space-y-3 text-[13px] text-[#211A16]">
            <p className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-[#A98B5E]" />
              {SITE_CONFIG.email}
            </p>
            <p className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-[#A98B5E]" />
              Dispatched across India
            </p>
          </div>
        </div>

        <div className="md:col-span-7 rounded-[10px] bg-[#EAE3DA] border border-[#D8CFC4] p-7">
          {sent ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="w-10 h-10 text-[#A98B5E] mx-auto" />
              <p className="mt-3 font-serif text-[22px] text-[#211A16]">
                Message Received
              </p>
              <p className="mt-1 text-[13px] text-[#6B5F56]">
                Thank you for reaching out. We will get back to you shortly at {email}.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                  Your Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[10.5px] uppercase tracking-[0.12em] text-[#6B5F56] mb-1">
                  Message
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#D8CFC4] text-[13px]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase py-3.5 cursor-pointer hover:bg-[#342A24] disabled:opacity-50"
              >
                {submitting ? "SENDING..." : "SEND MESSAGE"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
