import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireAdminPage } from "@/lib/auth/guards";

const { products, product_variants } = schema;

export type BarcodeLabel = {
  variantId: string;
  productId: string;
  name: string;
  color: string;
  size: string;
  price: number;
  code: string;
  stock: number;
};

/** A code that came printed on the piece (EAN-8/UPC/EAN-13/DUN-14): the
 * piece already has a barcode, so it needs no line on the sheet. */
export function isFactoryCode(code: string): boolean {
  return /^\d{8}$|^\d{12,14}$/.test(code.trim());
}

/**
 * "Folha de códigos": every live variant with a SKU — the SKU is what the
 * barcode reader types in "Vendas loja → Nova venda". Deleted products
 * and archived variants stay out.
 */
export async function getBarcodeLabels(productId?: string): Promise<BarcodeLabel[]> {
  await requireAdminPage("/admin/imprimir/codigos");
  const db = getDb();
  const rows = await db
    .select({
      variantId: product_variants.id,
      productId: products.id,
      name: products.name,
      color: product_variants.color,
      size: product_variants.size,
      price: products.price,
      code: product_variants.sku,
      stock: product_variants.stock,
    })
    .from(product_variants)
    .innerJoin(products, eq(products.id, product_variants.product_id))
    .where(
      and(
        isNull(products.deleted_at),
        isNull(product_variants.archived_at),
        sql`coalesce(trim(${product_variants.sku}), '') <> ''`,
        productId ? eq(products.id, productId) : undefined,
      ),
    )
    .orderBy(asc(products.name), sql`${product_variants}.rowid`);
  return rows.map((row) => ({ ...row, code: (row.code ?? "").trim() }));
}
