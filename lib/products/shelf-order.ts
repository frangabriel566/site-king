import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { schema, type Db } from "@/lib/db";
import type { ProductSection } from "@/lib/sections";

const { product_sections, products } = schema;

export type ShelfEntry = { product_id: string; position: number };

/**
 * "Ordem" works like moving a card in a list: typing 6 puts the product
 * in 6th place — right after the 5th — and the old 6th onwards move one
 * place down. The shelf is renumbered 1, 2, 3… with no gaps or ties.
 *
 * `others`: the other numbered products on the shelf, in their current
 * order. `mine`: the place typed for this product (null = not numbered,
 * or not on this shelf — the others just close the gap it left).
 * A number past the end puts it last.
 *
 * Returns the new position of every numbered product, this one included.
 */
export function planShelfOrder(
  others: ShelfEntry[],
  productId: string,
  mine: number | null,
): Map<string, number> {
  const ids = others.filter((entry) => entry.product_id !== productId).map((entry) => entry.product_id);
  if (mine !== null) {
    const index = Math.min(Math.max(1, Math.trunc(mine)), ids.length + 1) - 1;
    ids.splice(index, 0, productId);
  }
  return new Map(ids.map((id, index) => [id, index + 1]));
}

/**
 * The UPDATEs that make room on each shelf the product was or now is on,
 * plus this product's own (possibly clamped) position per shelf. Read
 * before the save; run in the same batch, after the product's own rows.
 */
export async function shelfReorderStatements(
  db: Db,
  productId: string,
  wanted: { section: ProductSection; position: number | null }[],
  sectionsBefore: ProductSection[],
): Promise<{ statements: BatchItem<"sqlite">[]; positions: Map<ProductSection, number | null> }> {
  const positions = new Map<ProductSection, number | null>();
  for (const entry of wanted) positions.set(entry.section, entry.position);

  const touched = [...new Set<ProductSection>([...sectionsBefore, ...wanted.map((w) => w.section)])];
  if (touched.length === 0) return { statements: [], positions };

  // Every product on these shelves, in the order the site shows them:
  // numbered first (1, 2, 3…), then the blank ones, newest first. Blank
  // ones count as places too — typing 6 means "6th card on the site",
  // even when the cards before it were never numbered.
  const rows = await db
    .select({
      product_id: product_sections.product_id,
      section: product_sections.section,
      position: product_sections.position,
    })
    .from(product_sections)
    .innerJoin(products, eq(products.id, product_sections.product_id))
    .where(
      and(
        inArray(product_sections.section, touched),
        ne(product_sections.product_id, productId),
        isNull(products.deleted_at),
        // Only what the site shows: a hidden (inactive) product is not a place.
        eq(products.status, "active"),
      ),
    )
    .orderBy(
      asc(product_sections.section),
      sql`${product_sections.position} is null`,
      asc(product_sections.position),
      desc(products.created_at),
    );

  const statements: BatchItem<"sqlite">[] = [];
  for (const section of touched) {
    const mine = positions.get(section) ?? null;
    // Without a number of its own, this product only leaves a gap among the
    // numbered ones; the blank ones stay blank.
    const others = rows
      .filter((row) => row.section === section && (mine !== null || row.position !== null))
      .map((row) => ({ product_id: row.product_id, position: row.position as number }));
    const plan = planShelfOrder(others, productId, mine);

    if (positions.get(section) != null) positions.set(section, plan.get(productId) ?? null);
    for (const other of others) {
      const next = plan.get(other.product_id);
      if (next !== undefined && next !== other.position) {
        statements.push(
          db
            .update(product_sections)
            .set({ position: next })
            .where(
              and(eq(product_sections.product_id, other.product_id), eq(product_sections.section, section)),
            ) as BatchItem<"sqlite">,
        );
      }
    }
  }
  return { statements, positions };
}
