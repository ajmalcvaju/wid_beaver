import { buildMetadata } from "@/lib/seo";
import { SITE_CONFIG } from "@/config/site";

export const metadata = buildMetadata({
  title: "Frequently Asked Questions",
  description:
    "Shipping, returns, heavyweight 240 GSM sizing, garment care, and policy answers for WildBeaver Apparel.",
  path: "/faq",
});

const FAQS = [
  {
    id: "shipping",
    q: "How long does shipping take across India?",
    a: "Orders of ₹1,499 and above qualify for FREE express shipping across India. Orders below ₹1,499 carry a flat ₹50 shipping charge. Orders dispatch within 24–48 hours and typically arrive in 3–5 business days.",
  },
  {
    id: "returns",
    q: "What is your return and size exchange policy?",
    a: "We offer hassle-free 3-day size exchanges and returns on unworn tees with original woven tags and rigid packaging intact.",
  },
  {
    id: "fabric",
    q: "How heavy is the cotton and will it shrink?",
    a: "All core WildBeaver tees are knitted from 240 GSM 100% combed cotton (260 GSM for our Invicto Oversized line) and are bio-washed & pre-shrunk to hold their shape.",
  },
  {
    id: "cod",
    q: "Is Cash on Delivery (COD) available?",
    a: "Yes — Cash on Delivery is available across serviceable Indian PIN codes with no extra fee.",
  },
];

export default function FaqPage() {
  return (
    <section className="w-full bg-[#F8F5F0] py-14 lg:py-20">
      <div className="max-w-[880px] mx-auto px-6 sm:px-10">
        <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56]">
          HELP CENTER
        </p>
        <h1 className="mt-2 font-serif text-[34px] uppercase tracking-[0.04em] text-[#211A16]">
          FREQUENTLY ASKED QUESTIONS
        </h1>

        <div className="mt-10 space-y-5">
          {FAQS.map((item) => (
            <article
              key={item.id}
              id={item.id}
              className="rounded-[10px] bg-[#EAE3DA] border border-[#D8CFC4] p-6"
            >
              <h2 className="font-serif text-[19px] text-[#211A16]">{item.q}</h2>
              <p className="mt-2.5 text-[13.5px] leading-[1.7] text-[#4A403A]">
                {item.a}
              </p>
              {item.id === "shipping" && (
                <p className="mt-3 text-[13px] text-[#4A403A]">
                  For any shipping or delivery queries, email us at{" "}
                  <a
                    href={`mailto:${SITE_CONFIG.email}`}
                    className="font-semibold text-[#211A16] underline underline-offset-4 hover:text-[#A98B5E] transition-colors"
                  >
                    {SITE_CONFIG.email}
                  </a>
                  .
                </p>
              )}
            </article>
          ))}
        </div>

        <div
          id="privacy"
          className="mt-14 pt-8 border-t border-[#E5DDD3] space-y-3 text-[12.5px] text-[#6B5F56]"
        >
          <h2 className="font-serif text-[18px] uppercase text-[#211A16]">
            PRIVACY POLICY &amp; TERMS
          </h2>
          <p id="terms">
            WildBeaver Apparel collects only the contact and shipping details required to fulfill your order and provide delivery updates. We never sell customer data to third parties. All prices are inclusive of applicable Indian GST.
          </p>
        </div>
      </div>
    </section>
  );
}
