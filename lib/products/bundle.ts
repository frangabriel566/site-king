import { formatCurrency } from "@/lib/format";
import { roundMoney } from "@/lib/money";

/**
 * "Leve 3 por R$ 100": a price for a group of the same product, any colors
 * and sizes. Set per product in the panel, kept in `product_bundles`.
 *
 * Plain functions: the bag (browser) and the order (server) split the same
 * lines the same way, so what is shown is what is charged, to the cent.
 */
export type ProductBundle = { qty: number; price: number };
export type BundleMap = Record<string, ProductBundle>;

/** Units of one line at one price. R$ 100 / 3 doesn't divide, so a group
 * is 33,34 + 33,33 + 33,33: the parts always add up to the group's price. */
export type PricedPart = { unitPrice: number; qty: number };

export type BundleLine = { productId: string; price: number; qty: number };

export function bundleLabel(bundle: ProductBundle): string {
  return `${bundle.qty} por ${formatCurrency(bundle.price)}`;
}

/** Only a bundle that is really cheaper than buying one by one counts. */
export function isWorthwhile(bundle: ProductBundle | null | undefined, price: number): boolean {
  return Boolean(
    bundle && bundle.qty >= 2 && bundle.price > 0 && bundle.price < roundMoney(price * bundle.qty),
  );
}

/** Each line's parts, in the order given. Full groups get the bundle's
 * price; what is left over costs the normal price. */
export function priceLines(lines: BundleLine[], bundles: BundleMap): PricedPart[][] {
  const units = new Map<string, number>();
  for (const line of lines) units.set(line.productId, (units.get(line.productId) ?? 0) + line.qty);
  const taken = new Map<string, number>();

  return lines.map((line) => {
    const bundle = bundles[line.productId];
    if (line.qty <= 0) return [];
    if (!bundle || !isWorthwhile(bundle, line.price)) {
      return [{ unitPrice: line.price, qty: line.qty }];
    }
    const inGroups = Math.floor((units.get(line.productId) ?? 0) / bundle.qty) * bundle.qty;
    const cents = Math.round(bundle.price * 100);
    const base = Math.floor(cents / bundle.qty);
    const extra = cents - base * bundle.qty;

    const parts = new Map<number, number>();
    let index = taken.get(line.productId) ?? 0;
    for (let i = 0; i < line.qty; i += 1, index += 1) {
      const unitPrice =
        index < inGroups ? (base + (index % bundle.qty < extra ? 1 : 0)) / 100 : line.price;
      parts.set(unitPrice, (parts.get(unitPrice) ?? 0) + 1);
    }
    taken.set(line.productId, index);
    return [...parts].map(([unitPrice, qty]) => ({ unitPrice, qty }));
  });
}

export function partsTotal(parts: PricedPart[]): number {
  return roundMoney(parts.reduce((sum, part) => sum + part.unitPrice * part.qty, 0));
}
