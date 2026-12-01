import Image from "next/image";
import { SITE_CONFIG } from "@/config/site";

export function PackagingShowcaseSection() {
  const { packagingShowcase } = SITE_CONFIG;

  return (
    <section
      aria-labelledby="packaging-showcase-heading"
      className="w-full bg-[#F8F5F0] border-t border-[#EAE2D8] py-16 lg:py-20 overflow-hidden"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        {/* Giant Watermarked Title + Centered Brand Name + Italic Subtitle */}
        <div className="relative text-center">
          <p
            aria-hidden="true"
            className="font-serif uppercase text-[34px] sm:text-[58px] lg:text-[82px] tracking-[0.12em] text-[#211A16]/[0.045] leading-none select-none whitespace-nowrap overflow-hidden"
          >
            {packagingShowcase.watermark}
          </p>
          <h2
            id="packaging-showcase-heading"
            className="relative z-10 -mt-5 sm:-mt-8 lg:-mt-10 font-serif text-[20px] sm:text-[23px] tracking-[0.2em] uppercase text-[#211A16] font-normal"
          >
            {packagingShowcase.brandTitle}
          </h2>
          <p className="mt-3 font-serif italic text-[13px] sm:text-[14px] text-[#6B5F56]">
            {packagingShowcase.subtitle}
          </p>
        </div>

        {/* 4-Column Packaging Cards */}
        <div className="mt-11 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {packagingShowcase.items.map((item) => (
            <article
              key={item.title}
              className="rounded-[10px] bg-[#EAE3DA] border border-[#E2D9CE] p-3.5 pb-6 shadow-[0_2px_10px_rgba(33,26,22,0.03)] flex flex-col"
            >
              <div className="relative aspect-[4/3] w-full rounded-[6px] overflow-hidden bg-[#DDD4C8]">
                <Image
                  src={item.image}
                  alt={`WildBeaver ${item.title}`}
                  fill
                  quality={80}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover object-center"
                />
              </div>
              <h3 className="mt-5 text-center text-[12px] font-semibold tracking-[0.11em] uppercase text-[#211A16]">
                {item.title}
              </h3>
              <p className="mt-2 text-center text-[11.5px] leading-[1.6] text-[#6B5F56] px-2">
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
