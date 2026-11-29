import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "./product-card";
import { ScrollRail } from "./scroll-rail";
import type { ProductListItem } from "@/lib/data/products";

export function ProductRail({
  title,
  products,
  seeAllHref,
  tag,
  dark = false,
}: {
  title: string;
  products: ProductListItem[];
  seeAllHref?: string;
  /** A short highlight beside the title, e.g. "até 40% off". */
  tag?: string | null;
  /** A full-width black band (the "Black da GC" shelf): the footer's
   * inverted tokens, so the title, cards and prices all read white on
   * black without a dark variant of each component. */
  dark?: boolean;
}) {
  if (products.length === 0) return null;

  const rail = (
    <section
      className={`mx-auto max-w-[1400px] px-4 md:px-8 ${dark ? "py-8 md:py-12" : "py-6 md:py-8"}`}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex flex-wrap items-baseline gap-x-2 text-xl font-bold text-fg md:text-2xl">
          {title}
          {/* The space keeps "Ofertas até 17% off" two words for a screen
              reader; the flex gap is what spaces them on screen. */}
          {tag && (
            <>
              {" "}
              <span className="text-sm font-bold uppercase text-discount md:text-base">{tag}</span>
            </>
          )}
        </h2>
        {seeAllHref && (
          <Link
            href={seeAllHref}
            className="flex items-center gap-1 text-sm font-medium text-gold-text hover:underline"
          >
            Ver tudo <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      <ScrollRail className="gap-4 pb-2" label={title}>
        {products.map((product) => (
          <div key={product.id} className="w-[45vw] shrink-0 sm:w-56 lg:w-64">
            <ProductCard product={product} />
          </div>
        ))}
      </ScrollRail>
    </section>
  );

  if (!dark) return rail;
  return <div className="storefront-invert my-4 bg-bg text-fg md:my-6">{rail}</div>;
}
