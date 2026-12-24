import Image from "next/image";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "About Us — Built Wild Live Free",
  description:
    "The story behind WildBeaver — rugged outdoor monochrome T-shirts, The Untamed Beaver emblem, and 240 GSM combed cotton craftsmanship.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <div className="w-full bg-[#F8F5F0]">
      {/* Dark Banner */}
      <section className="w-full bg-[#211A16] text-[#F8F5F0] py-20 lg:py-24">
        <div className="max-w-[1100px] mx-auto px-6 sm:px-10 text-center">
          <p className="text-[10.5px] tracking-[0.18em] uppercase text-[#C4A46E]">
            THE WILDBEAVER STORY
          </p>
          <h1 className="mt-3 font-serif text-[38px] sm:text-[52px] uppercase tracking-[0.04em] leading-tight">
            BUILT WILD LIVE FREE
          </h1>
          <p className="mt-5 text-[14.5px] leading-[1.8] text-[#C7BEB5] max-w-[660px] mx-auto">
            WildBeaver is a T-shirt brand with a rugged, outdoor spirit. Every mark we create has to work hardest on the garment itself — bold enough for a big chest print, simple enough for a small woven neck label, and with enough attitude to make people want to wear it.
          </p>
        </div>
      </section>

      {/* The Concept */}
      <section
        id="craftsmanship"
        className="max-w-[1280px] mx-auto px-6 sm:px-10 py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center"
      >
        <div className="lg:col-span-6 relative aspect-[4/3] rounded-[10px] overflow-hidden bg-[#E2D9CE] border border-[#D8CFC4]">
          <Image
            src="/images/packaging/woven-tag.jpg"
            alt="WildBeaver woven neck label and heavyweight cotton collar"
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
        <div className="lg:col-span-6 space-y-5">
          <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#A98B5E]">
            THE UNTAMED BEAVER
          </p>
          <h2 className="font-serif text-[30px] sm:text-[36px] uppercase text-[#211A16] leading-tight">
            ONE COLOUR. FULL IMPACT.
          </h2>
          <p className="text-[14px] leading-[1.8] text-[#4A403A]">
            Our primary mark depicts a beaver standing proud on a rocky ridge, head raised — drawn with rough, wild fur strokes that give it energy and attitude. Paired with our hand-brushed rugged wordmark and standalone Beaver Tail icon, the identity flips cleanly between white-on-black and black-on-white for crisp screen printing and woven tags.
          </p>
          <div id="fabric" className="pt-4 border-t border-[#E5DDD3] space-y-2 text-[13px] text-[#4A403A]">
            <p>
              <strong className="text-[#211A16]">Fabric:</strong> 100% Combed Heavyweight Cotton (240–260 GSM), bio-washed and pre-shrunk.
            </p>
            {/* Temporarily hidden */}
            <p className="hidden">
              <strong className="text-[#211A16]">Packaging:</strong> Delivered in our textured ivory rigid box with a woven sleeve tag and gold-foil thank you card.
            </p>
          </div>
          <Link
            href="/shop"
            className="inline-block mt-4 bg-[#211A16] text-[#F8F5F0] text-[11px] tracking-[0.16em] uppercase px-9 py-3.5 hover:bg-[#342A24]"
          >
            EXPLORE THE TEES
          </Link>
        </div>
      </section>
    </div>
  );
}
