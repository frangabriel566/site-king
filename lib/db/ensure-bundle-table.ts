import "server-only";
import { getDb } from "@/lib/db";

/**
 * Creates `product_bundles` on the live database the first time it is
 * needed (migration 0021), so the feature works right after the deploy —
 * the same idea as ensure-banner-columns.ts. Its own table on purpose: no
 * existing query reads it, so the rest of the store can't break over it.
 */
const NAME = "0021_product_bundles.sql";
const CREATE = `CREATE TABLE IF NOT EXISTS \`product_bundles\` (
	\`product_id\` text PRIMARY KEY NOT NULL,
	\`qty\` integer NOT NULL,
	\`price\` real NOT NULL,
	FOREIGN KEY (\`product_id\`) REFERENCES \`products\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "product_bundles_qty_check" CHECK("product_bundles"."qty" >= 2),
	CONSTRAINT "product_bundles_price_check" CHECK("product_bundles"."price" > 0)
)`;

let ready: Promise<void> | null = null;

async function apply(): Promise<void> {
  const db = getDb().$client;
  const { results } = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('product_bundles', 'd1_migrations')",
    )
    .all<{ name: string }>();
  const tables = new Set(results.map((row) => row.name));
  if (tables.has("product_bundles")) return;
  await db.prepare(CREATE).run();
  if (tables.has("d1_migrations")) {
    // Recorded so a later `db:migrate:remote` skips it.
    await db
      .prepare(
        "INSERT INTO d1_migrations (name) SELECT ?1 WHERE NOT EXISTS (SELECT 1 FROM d1_migrations WHERE name = ?1)",
      )
      .bind(NAME)
      .run();
  }
}

export function ensureBundleTable(): Promise<void> {
  ready ??= apply().catch((error) => {
    ready = null; // try again on the next request
    throw error;
  });
  return ready;
}
