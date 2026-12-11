import Link from "next/link";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Privacy Policy — WildBeaver",
  description:
    "How WildBeaver (operated by BV&J CO.) collects, uses, protects, and deletes your personal data, including WhatsApp OTP/order notifications and Razorpay payments.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <div className="w-full bg-[#F8F5F0]">
      {/* Dark Banner */}
      <section className="w-full bg-[#211A16] text-[#F8F5F0] py-16 lg:py-20">
        <div className="max-w-[960px] mx-auto px-6 sm:px-10 text-center">
          <p className="text-[10.5px] tracking-[0.18em] uppercase text-[#C4A46E]">
            LEGAL &amp; DATA PROTECTION
          </p>
          <h1 className="mt-3 font-serif text-[34px] sm:text-[46px] uppercase tracking-[0.04em] leading-tight">
            PRIVACY POLICY
          </h1>
          <p className="mt-4 text-[13.5px] leading-[1.8] text-[#C7BEB5] max-w-[620px] mx-auto">
            Effective Date: December 2026 · Operated by BV&amp;J CO. (WildBeaver)
          </p>
        </div>
      </section>

      {/* Policy Content */}
      <section className="max-w-[880px] mx-auto px-6 sm:px-10 py-14 lg:py-20 space-y-10 text-[14px] leading-[1.85] text-[#4A403A]">
        <div className="space-y-3">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            1. Who We Are
          </h2>
          <p>
            WildBeaver (<strong className="text-[#211A16]">wildbeaver.in</strong>) is owned and
            operated by <strong className="text-[#211A16]">BV&amp;J CO.</strong>, an Indian
            partnership firm with its registered office at 1st Floor, 17/373 A (New No. 20/586),
            Kolakkattil Building, Parambil Bazar, Poloor West, Kozhikode, Kerala 673012, India
            (GSTIN: <strong className="text-[#211A16]">32ABHFB8691E1ZE</strong>). We are committed
            to protecting your privacy in accordance with applicable Indian laws, including the
            Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            2. Information We Collect
          </h2>
          <p>When you browse, sign in, or place an order on WildBeaver, we may collect:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-[#211A16]">Contact &amp; Account Details:</strong> Full name,
              mobile/WhatsApp number, email address, and shipping/billing address.
            </li>
            <li>
              <strong className="text-[#211A16]">Order &amp; Transaction Data:</strong> Products
              purchased, sizes, order numbers, GST invoice details, and payment status.
            </li>
            <li>
              <strong className="text-[#211A16]">Technical &amp; Usage Data:</strong> Browser type,
              IP address, device details, and essential cookies required for your cart, session, and
              site security.
            </li>
          </ul>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            3. WhatsApp Business Messaging (OTP, Order Updates &amp; Offers)
          </h2>
          <p>
            WildBeaver uses the official <strong className="text-[#211A16]">Meta WhatsApp Business Cloud API</strong> to
            communicate with you on the mobile number you provide:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong className="text-[#211A16]">Authentication (OTP):</strong> One-time
              verification passcodes to securely log in or verify your account.
            </li>
            <li>
              <strong className="text-[#211A16]">Transactional Order Notifications:</strong> Order
              confirmations, dispatch alerts, shipping/tracking updates, and return/refund status.
            </li>
            <li>
              <strong className="text-[#211A16]">Promotional Updates (Opt-In):</strong> New drop
              announcements, seasonal offers, and coupon codes if you have opted in. You may opt out
              of marketing messages at any time by replying <strong className="text-[#211A16]">STOP</strong> on
              WhatsApp or emailing{" "}
              <a
                href="mailto:support@wildbeaver.in"
                className="text-[#211A16] underline hover:text-[#A98B5E]"
              >
                support@wildbeaver.in
              </a>
              .
            </li>
          </ul>
          <p>
            We never sell, rent, or share your WhatsApp number with third-party marketers. Your
            phone number is shared with Meta Platforms only as necessary to deliver the messages you
            requested.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            4. Payments via Razorpay
          </h2>
          <p>
            All online payments (UPI, Credit/Debit Cards, Net Banking, and Wallets) are processed
            securely through <strong className="text-[#211A16]">Razorpay</strong>, a PCI-DSS
            compliant payment gateway. WildBeaver (BV&amp;J CO.) does{" "}
            <strong className="text-[#211A16]">not</strong> store your card numbers, CVV, UPI PIN,
            or net-banking credentials on our servers. We only store payment confirmation IDs and
            transaction status to fulfil your order and generate your GST Tax Invoice.
          </p>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            5. Third-Party Service Providers &amp; Data Security
          </h2>
          <p>
            We use trusted infrastructure providers — including Firebase (Google Cloud) for database
            and authentication, Vercel for hosting, Meta Platforms for WhatsApp messaging, Razorpay
            for payment processing, and Indian courier partners for order delivery. All data in
            transit is encrypted via HTTPS/TLS, and access is strictly limited to authorized
            personnel.
          </p>
        </div>

        <div id="data-deletion" className="space-y-3 border-t border-[#E5DDD3] pt-8 scroll-mt-24">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            6. User Data Deletion Instructions
          </h2>
          <p>
            You have the right to access, correct, or request permanent deletion of your personal
            data held by WildBeaver (including your account profile, saved addresses, and WhatsApp
            phone number). To request data deletion:
          </p>
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>
              Email{" "}
              <a
                href="mailto:support@wildbeaver.in?subject=Data%20Deletion%20Request%20-%20WildBeaver"
                className="text-[#211A16] underline hover:text-[#A98B5E]"
              >
                support@wildbeaver.in
              </a>{" "}
              with the subject line <strong className="text-[#211A16]">&ldquo;Data Deletion Request&rdquo;</strong>,
              or submit a request through our{" "}
              <Link href="/contact" className="text-[#211A16] underline hover:text-[#A98B5E]">
                Contact Page
              </Link>
              .
            </li>
            <li>
              Include the registered email address or mobile/WhatsApp number associated with your
              WildBeaver account.
            </li>
            <li>
              We will verify your request and permanently delete your personal account data within{" "}
              <strong className="text-[#211A16]">7 business days</strong> (excluding statutory GST
              invoice records that must be retained under Indian tax law).
            </li>
          </ol>
        </div>

        <div className="space-y-3 border-t border-[#E5DDD3] pt-8">
          <h2 className="font-serif text-[20px] uppercase tracking-[0.04em] text-[#211A16]">
            7. Contact &amp; Grievance Officer
          </h2>
          <p>
            If you have any questions about this Privacy Policy or how your data is handled, please
            contact us:
          </p>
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
