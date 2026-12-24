import "server-only";
import { inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { ensureBundleTable } from "@/lib/db/ensure-bundle-table";
import { safeQuery } from "@/lib/data/safe";
import type { BundleMap, ProductBundle } from "@/lib/products/bundle";

const { product_bundles } = schema;

/**
 * The bundles of these products. Throws when the database does: an order
 * must fail and be retried, never quietly charge the full price for a
 * promotion the shopper saw.
 */
export async function getBundles(productIds: string[]): Promise<BundleMap> {
  const ids = [...new Set(productIds)].slice(0, 50);
  if (ids.length === 0) return {};
  await ensureBundleTable();
  const rows = await getDb()
    .select()
    .from(product_bundles)
    .where(inArray(product_bundles.product_id, ids));
  return Object.fromEntries(
    rows.map((row) => [row.product_id, { qty: row.qty, price: row.price }]),
  );
}

/** For showing on a page: no bundle if the read fails. */
export async function getProductBundle(productId: string): Promise<ProductBundle | null> {
  return safeQuery(async () => (await getBundles([productId]))[productId] ?? null, null);
}
