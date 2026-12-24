import type { CartItem } from "@/lib/cart/types";
import type { BagPrices } from "@/lib/hooks/use-bag-prices";
import { bundleLabel } from "@/lib/products/bundle";

/** Under a bag line: the promotion applied, or what is missing for it. */
export function BagBundleNote({ item, prices }: { item: CartItem; prices: BagPrices }) {
  const bundle = prices.bundleOf(item);
  if (!bundle) return null;
  const missing = prices.missingFor(item);
  return (
    <p className="mt-1 text-xs font-semibold text-buy">
      {missing === 0
        ? `Promoção ${bundleLabel(bundle)} aplicada`
        : `Falta${missing === 1 ? "" : "m"} ${missing} para levar ${bundleLabel(bundle)}`}
    </p>
  );
}
