import Image from "next/image";
import Link from "next/link";
import { SEED_PRODUCTS } from "@/data/seed";
import { formatPrice } from "@/lib/format";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "Compare T-Shirts",
  description:
    "Compare WildBeaver heavyweight 240 GSM and 260 GSM oversized tees side-by-side by fabric weight, fit, artwork, and price.",
  path: "/compare",
});

export default function ComparePage() {
  const tees = SEED_PRODUCTS.slice(0, 5);

  return (
    <section className="w-full bg-[#F8F5F0] py-12 lg:py-16">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10">
        <div className="pb-6 border-b border-[#E5DDD3]">
          <p className="text-[10.5px] tracking-[0.16em] uppercase text-[#6B5F56]">
            SIDE-BY-SIDE GUIDE
          </p>
          <h1 className="mt-2 font-serif text-[32px] sm:text-[40px] uppercase tracking-[0.04em] text-[#211A16]">
            COMPARE OUR TEES
          </h1>
        </div>

        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#D8CFC4]">
                <th className="py-4 pr-4 text-[11px] uppercase tracking-[0.14em] text-[#6B5F56] w-[180px]">
                  Specification
                </th>
                {tees.map((p) => (
                  <th key={p.id} className="py-4 px-3 text-center align-top">
                    <Link href={`/products/${p.slug}`} className="block group">
                      <div className="relative aspect-[4/5] w-32 mx-auto rounded-[6px] overflow-hidden bg-[#E2D9CE] border border-[#D8CFC4]">
                        <Image
                          src={p.images[0]}
                          alt={p.name}
                          fill
                          sizes="128px"
                          className="object-cover"
                        />
                      </div>
                      <p className="mt-3 font-serif text-[15px] uppercase tracking-[0.06em] text-[#211A16] group-hover:text-[#A98B5E]">
                        {p.name}
                      </p>
                      <p className="text-[12px] text-[#6B5F56] font-normal mt-0.5">
                        {formatPrice(p.price)}
                      </p>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="text-[12.5px] text-[#211A16]">
              <tr className="border-b border-[#E5DDD3]">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Weight / Type
                </td>
                {tees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.subtitle}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3] bg-[#EAE3DA]/40">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Fabric
                </td>
                {tees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.fabric}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3]">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Silhouette / Fit
                </td>
                {tees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.fit}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#E5DDD3] bg-[#EAE3DA]/40">
                <td className="py-4 pr-4 uppercase text-[10.5px] tracking-[0.12em] text-[#6B5F56]">
                  Colourway
                </td>
                {tees.map((p) => (
                  <td key={p.id} className="py-4 px-3 text-center">
                    {p.colors[0]?.name}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-5 pr-4" />
                {tees.map((p) => (
                  <td key={p.id} className="py-5 px-3 text-center">
                    <Link
                      href={`/products/${p.slug}`}
                      className="inline-block bg-[#211A16] text-[#F8F5F0] text-[10px] tracking-[0.14em] uppercase px-5 py-2.5 hover:bg-[#342A24]"
                    >
                      VIEW TEE
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
