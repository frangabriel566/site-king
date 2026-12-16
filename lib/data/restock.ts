import "server-only";
import { and, asc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { CONFIRMED_ORDER_STATUSES } from "@/lib/constants";
import {
  buildRestockReport,
  restockStart,
  type RestockRange,
  type RestockReport,
} from "@/lib/reports/restock";

const { categories, order_items, orders, product_variants, products, store_sale_items, store_sales } = schema;

export type RestockCategory = { slug: string; name: string };

/**
 * Painel → Reposição. Sales are the ones Relatórios counts: confirmed site
 * orders plus "Vendas na loja" that weren't undone. Callers check the admin
 * first: the page with requireAdminPage, the spreadsheet with requireAdmin.
 */
export async function getRestockReport(
  range: RestockRange,
  category: string | null = null,
): Promise<{ report: RestockReport; categories: RestockCategory[] }> {
  const db = getDb();
  const start = restockStart(range);
  const [variants, siteSales, storeSales, allCategories] = await Promise.all([
    db
      .select({
        id: product_variants.id,
        productId: products.id,
        product: products.name,
        category: categories.slug,
        color: product_variants.color,
        size: product_variants.size,
        stock: product_variants.stock,
        // The colour's own photo, else the product's first one.
        image: sql<string | null>`coalesce(${product_variants.image_url}, (select "url" from "product_images" where "product_images"."product_id" = ${products.id} order by "position" limit 1))`,
      })
      .from(product_variants)
      .innerJoin(products, eq(products.id, product_variants.product_id))
      .leftJoin(categories, eq(categories.id, products.category_id))
      .where(
        and(
          isNull(product_variants.archived_at),
          isNull(products.deleted_at),
          ne(products.status, "archived"),
          category ? eq(categories.slug, category) : undefined,
        ),
      ),
    db
      .select({
        variantId: order_items.variant_id,
        productId: order_items.product_id,
        color: order_items.color,
        size: order_items.size,
        qty: sql<number>`sum(${order_items.qty})`,
      })
      .from(order_items)
      .innerJoin(orders, eq(orders.id, order_items.order_id))
      .where(and(inArray(orders.status, CONFIRMED_ORDER_STATUSES), gte(orders.created_at, start)))
      .groupBy(order_items.variant_id, order_items.product_id, order_items.color, order_items.size),
    db
      .select({
        variantId: store_sale_items.variant_id,
        productId: store_sale_items.product_id,
        color: store_sale_items.color,
        size: store_sale_items.size,
        qty: sql<number>`sum(${store_sale_items.qty})`,
      })
      .from(store_sale_items)
      .innerJoin(store_sales, eq(store_sales.id, store_sale_items.sale_id))
      .where(and(isNull(store_sales.canceled_at), gte(store_sales.created_at, start)))
      .groupBy(
        store_sale_items.variant_id,
        store_sale_items.product_id,
        store_sale_items.color,
        store_sale_items.size,
      ),
    db.select({ slug: categories.slug, name: categories.name }).from(categories).orderBy(asc(categories.name)),
  ]);
  return {
    report: buildRestockReport(variants, [...siteSales, ...storeSales]),
    categories: allCategories,
  };
}
