import "server-only";
import { and, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { CONFIRMED_ORDER_STATUSES } from "@/lib/constants";
import { onlyDigits } from "@/lib/validations/cpf";
import type { Buyer } from "@/lib/coupons/first-purchase";

const { orders, store_customers, store_sales } = schema;

/** Older orders may hold "(86) 99999-0000" or a +55 in front. */
function digitsOf(value: SQL): SQL {
  return sql`replace(replace(replace(replace(replace(replace(${value}, ' ', ''), '(', ''), ')', ''), '-', ''), '.', ''), '+', '')`;
}

/**
 * Whether this CPF or phone already bought: a confirmed order (site or
 * WhatsApp) or a sale at the store that wasn't undone. An order still
 * waiting, abandoned or canceled is not a purchase.
 */
export async function hasBoughtBefore(buyer: Buyer): Promise<boolean> {
  const document = onlyDigits(buyer.document ?? "");
  const phone = onlyDigits(buyer.phone ?? "");
  const matches: SQL[] = [];
  if (document) {
    matches.push(
      sql`${digitsOf(sql`json_extract(${orders.customer_snapshot}, '$.document')`)} = ${document}`,
    );
  }
  if (phone) {
    const phones = [phone, `55${phone}`];
    matches.push(
      inArray(digitsOf(sql`json_extract(${orders.customer_snapshot}, '$.phone')`), phones),
      inArray(digitsOf(sql`${orders.customer_phone}`), phones),
    );
  }
  if (matches.length === 0) return false;

  const db = getDb();
  const [order] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(inArray(orders.status, CONFIRMED_ORDER_STATUSES), or(...matches)))
    .limit(1);
  if (order) return true;
  if (!phone) return false;

  const [sale] = await db
    .select({ id: store_sales.id })
    .from(store_sales)
    .innerJoin(store_customers, eq(store_customers.id, store_sales.customer_id))
    .where(and(eq(store_customers.phone, phone), isNull(store_sales.canceled_at)))
    .limit(1);
  return Boolean(sale);
}
