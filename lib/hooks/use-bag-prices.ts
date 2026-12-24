"use client";

import { useEffect, useMemo, useState } from "react";
import { getCartBundlesAction } from "@/lib/actions/checkout";
import type { CartItem } from "@/lib/cart/types";
import { roundMoney } from "@/lib/money";
import { partsTotal, priceLines, type BundleMap, type ProductBundle } from "@/lib/products/bundle";

export type BagPrices = {
  subtotal: number;
  /** What the line costs, the promotion included. */
  totalOf: (item: CartItem) => number;
  /** The product's "leve N por X", when there is one. */
  bundleOf: (item: CartItem) => ProductBundle | null;
  /** How many more of this product complete the next group (0 = complete). */
  missingFor: (item: CartItem) => number;
};

/**
 * Prices the bag with the "leve N por X" promotions as they are today. Until
 * the answer arrives it uses the promotion saved with the line when it was
 * added. The order is priced again on the server (lib/data/checkout.ts).
 *
 * @param items Only what can be sold: a sold-out line doesn't complete a group.
 */
export function useBagPrices(items: CartItem[], enabled = true): BagPrices {
  const [fetched, setFetched] = useState<{ key: string; bundles: BundleMap } | null>(null);
  const key = useMemo(
    () => [...new Set(items.map((item) => item.productId))].sort().join(","),
    [items],
  );

  useEffect(() => {
    if (!enabled || !key) return;
    let alive = true;
    getCartBundlesAction(key.split(","))
      .then((bundles) => {
        if (alive) setFetched({ key, bundles });
      })
      .catch(() => {
        // Keeps the saved ones; the server decides when the order is made.
      });
    return () => {
      alive = false;
    };
  }, [key, enabled]);

  return useMemo(() => {
    const bundles: BundleMap = {};
    if (fetched?.key === key) Object.assign(bundles, fetched.bundles);
    else for (const item of items) if (item.bundle) bundles[item.productId] = item.bundle;

    const totals = new Map<string, number>();
    const units = new Map<string, number>();
    priceLines(items, bundles).forEach((parts, index) => {
      const item = items[index];
      totals.set(item.variantId, partsTotal(parts));
      units.set(item.productId, (units.get(item.productId) ?? 0) + item.qty);
    });
    return {
      subtotal: roundMoney([...totals.values()].reduce((sum, value) => sum + value, 0)),
      totalOf: (item) => totals.get(item.variantId) ?? roundMoney(item.price * item.qty),
      bundleOf: (item) => (totals.has(item.variantId) ? (bundles[item.productId] ?? null) : null),
      missingFor: (item) => {
        const bundle = bundles[item.productId];
        const rest = bundle ? (units.get(item.productId) ?? 0) % bundle.qty : 0;
        return bundle && rest > 0 ? bundle.qty - rest : 0;
      },
    };
  }, [fetched, items, key]);
}
