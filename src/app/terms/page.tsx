import Link from "next/link";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Terms of Service — WildBeaver",
  description:
    "Terms of Service, Shipping Policy, Returns & Exchanges, and Refund Policy for WildBeaver (operated by BV&J CO.).",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <div className="w-full bg-[#F8F5F0]">
      {/* Dark Banner */}
      <section className="w-full bg-[#211A16] text-[#F8F5F0] py-16 lg:py-20">
        <div className="max-w-[960px] mx-auto px-6 sm:px-10 text-center">
          <p className="text-[10.5px] tracking-[0.18em] uppercase text-[#C4A46E]">
            STORE POLICIES
          </p>
          <h1 className="mt-3 font-serif text-[34px] sm:text-[46px] uppercase tracking-[0.04em] leading-tight">
            TERMS OF SERVICE
          </h1>
          <p className="mt-4 text-[13.5px] leading-[1.8] text-[#C7BEB5] max-w-[620px] mx-auto">
            Effective Date: December 2026 · Operated by BV&amp;J CO. (WildBeaver)
          </p>
        </div>
      </section>

      {/* Terms Content */}
      <section className="max-w-[880px] mx-auto px-6 sm:px-10 py-14 lg:py-20 space-y-10 text-[14px] leading-[1.85] text-[#4A403A]">
        <div className="space-y-3">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            1. Overview &amp; Acceptance
          </h2>
          <p>
            Welcome to <strong className="text-[#211A16]">WildBeaver</strong> (
            <strong className="text-[#211A16]">wildbeaver.in</strong>), operated by{" "}
            <strong className="text-[#211A16]">BV&amp;J CO.</strong>, Kozhikode, Kerala, India
            (GSTIN: 32ABHFB8691E1ZE). By accessing our website, creating an account, or purchasing
            from us, you agree to be bound by these Terms of Service and our{" "}
            <Link href="/privacy-policy" className="text-[#211A16] underline hover:text-[#A98B5E]">
              Privacy Policy
            </Link>
            .
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            2. Products, Pricing &amp; GST
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              All prices listed on WildBeaver are in Indian Rupees (INR / ₹) and are inclusive of
              applicable Goods and Services Tax (GST) unless stated otherwise.
            </li>
            <li>
              A GST-compliant Tax Invoice is generated for every confirmed order and can be
              downloaded from your account or order confirmation page.
            </li>
            <li>
              We take care to display garment colours, heavyweight cotton textures (240–260 GSM),
              and sizing accurately; minor variations may occur due to screen calibration or batch
              dyeing.
            </li>
          </ul>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            3. Orders &amp; Payments
          </h2>
          <p>
            We accept prepaid orders via <strong className="text-[#211A16]">Razorpay</strong> (UPI,
            Credit Cards, Debit Cards, and Net Banking) as well as Cash on Delivery (COD) where
            available. An order is confirmed once payment is verified (for prepaid orders) or
            accepted by our fulfilment system (for COD). We reserve the right to cancel or refuse an
            order in case of stock unavailability, pricing errors, or suspected fraudulent activity,
            with a full refund for any prepaid amount.
          </p>
        </div>

        <div id="shipping" className="space-y-3 border-t border-[#E5DDD3] pt-8 scroll-mt-24">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            4. Shipping &amp; Delivery Policy
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-[#211A16]">Shipping Coverage:</strong> We ship across India.
              Standard shipping is free on eligible orders across India.
            </li>
            <li>
              <strong className="text-[#211A16]">Dispatch Time:</strong> Orders are packed in our
              signature rigid box and dispatched within{" "}
              <strong className="text-[#211A16]">1–2 business days</strong>.
            </li>
            <li>
              <strong className="text-[#211A16]">Delivery Timeline:</strong> Standard delivery takes{" "}
              <strong className="text-[#211A16]">3–7 business days</strong> depending on your pin
              code and courier partner.
            </li>
            <li>
              <strong className="text-[#211A16]">Order Tracking:</strong> Tracking details are sent
              via WhatsApp/email and can be checked anytime on our{" "}
              <Link href="/track-order" className="text-[#211A16] underline hover:text-[#A98B5E]">
                Track Order
              </Link>{" "}
              page.
            </li>
          </ul>
        </div>

        <div id="returns" className="space-y-3 border-t border-[#E5DDD3] pt-8 scroll-mt-24">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            5. Returns, Exchanges &amp; Refunds Policy
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-[#211A16]">7-Day Return &amp; Size Exchange Window:</strong>{" "}
              You may request a return or size exchange within{" "}
              <strong className="text-[#211A16]">7 days of delivery</strong> from your{" "}
              <Link href="/account" className="text-[#211A16] underline hover:text-[#A98B5E]">
                Account
              </Link>{" "}
              page or by contacting{" "}
              <a
                href="mailto:support@wildbeaver.in"
                className="text-[#211A16] underline hover:text-[#A98B5E]"
              >
                support@wildbeaver.in
              </a>
              .
            </li>
            <li>
              <strong className="text-[#211A16]">Condition:</strong> Items must be unworn, unwashed,
              undamaged, and returned with original woven/paper tags and WildBeaver packaging
              intact.
            </li>
            <li>
              <strong className="text-[#211A16]">Damaged or Wrong Item:</strong> If you receive a
              defective or incorrect item, contact us within 48 hours of delivery with photos for a
              priority free replacement or full refund.
            </li>
            <li>
              <strong className="text-[#211A16]">Refund Processing:</strong> Once the returned item
              passes quality inspection, approved refunds are initiated within{" "}
              <strong className="text-[#211A16]">5–7 business days</strong> back to your original
              payment method via Razorpay (or via UPI/bank transfer for COD orders).
            </li>
          </ul>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            6. Cancellations
          </h2>
          <p>
            You may cancel an order before it has been dispatched from your{" "}
            <Link href="/account" className="text-[#211A16] underline hover:text-[#A98B5E]">
              Account
            </Link>{" "}
            page or by emailing{" "}
            <a
              href="mailto:support@wildbeaver.in"
              className="text-[#211A16] underline hover:text-[#A98B5E]"
            >
              support@wildbeaver.in
            </a>
            . Prepaid cancelled orders are refunded in full to the original payment source within
            5–7 business days. Once dispatched, orders follow our standard Return Policy.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            7. Electronic &amp; WhatsApp Communications
          </h2>
          <p>
            By signing in with your mobile number or placing an order, you consent to receive
            transactional communications via WhatsApp, SMS, and email (including OTP login codes and
            order/shipping updates). Promotional WhatsApp messages are optional and you may opt out
            at any time.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            8. Intellectual Property &amp; Governing Law
          </h2>
          <p>
            All trademarks, logos (including WildBeaver™ and The Untamed Beaver emblem), artwork,
            product photography, and website content are the exclusive property of{" "}
            <strong className="text-[#211A16]">BV&amp;J CO.</strong> and may not be reproduced
            without prior written consent. These Terms are governed by the laws of India, and any
            disputes shall be subject to the exclusive jurisdiction of the courts in Kozhikode,
            Kerala.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            9. Contact Us
          </h2>
          <div className="bg-[#EFE9E1] border border-[#D8CFC4] rounded-[8px] p-5 text-[13.5px] space-y-1">
            <p className="font-semibold text-[#211A16]">BV&amp;J CO. (WildBeaver)</p>
            <p>
              1st Floor, 17/373 A (New No. 20/586), Kolakkattil Building, Parambil Bazar, Poloor
              West, Kozhikode, Kerala 673012, India
            </p>
            <p>
              Email:{" "}
              <a
                href="mailto:support@wildbeaver.in"
                className="text-[#211A16] underline hover:text-[#A98B5E]"
              >
                support@wildbeaver.in
              </a>
            </p>
            <p>Phone / WhatsApp: +91 99473 66977</p>
          </div>
        </div>
      </section>
    </div>
  );
}
