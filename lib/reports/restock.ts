import { SIZE_ORDER, isColorlessVariant, isSimpleVariant } from "@/lib/constants";
import { localDayStart, localToday } from "@/lib/store-sales/period";

/**
 * Painel → Reposição: what to buy. Each live variation's stock against
 * what it sold (site and store) over the last N days.
 *
 * The suggestion is deliberately plain, so the store can check it by eye:
 * enough to sell the same again — sold in the period minus what is left.
 *
 * No `server-only`: pure functions, tested on their own.
 */

export const RESTOCK_RANGES = { "7": "7 dias", "30": "30 dias", "60": "60 dias", "90": "90 dias" } as const;
export type RestockRange = keyof typeof RESTOCK_RANGES;

export function resolveRestockRange(value: unknown): RestockRange {
  return typeof value === "string" && Object.hasOwn(RESTOCK_RANGES, value)
    ? (value as RestockRange)
    : "30";
}

/** UTC ISO start of the period: today and the N-1 days before it. */
export function restockStart(range: RestockRange, now: Date = new Date()): string {
  const day = new Date(`${localToday(now)}T12:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() - (Number(range) - 1));
  return localDayStart(day.toISOString().slice(0, 10)).toISOString();
}

export type RestockVariant = {
  id: string;
  productId: string;
  product: string;
  category: string | null;
  color: string;
  size: string;
  stock: number;
  image: string | null;
};

/** Pieces sold, as recorded on the sale's items. */
export type RestockSale = {
  variantId: string | null;
  productId: string | null;
  color: string | null;
  size: string | null;
  qty: number;
};

/**
 * - "acabou": none left and it sold in the period;
 * - "acabando": some left, but fewer than it sold in the period;
 * - "zerado": none left and nothing sold in the period — maybe because it
 *   has been missing all along, so there is no quantity to suggest.
 */
export type RestockStatus = "acabou" | "acabando" | "zerado";

export type RestockLine = RestockVariant & {
  sold: number;
  status: RestockStatus;
  /** Pieces to buy; null when there are no sales to go by. */
  buy: number | null;
};

export type RestockProduct = {
  id: string;
  name: string;
  image: string | null;
  /** Pieces the whole product sold, every colour and size. */
  sold: number;
  lines: RestockLine[];
};

export type RestockReport = {
  groups: Record<RestockStatus, RestockProduct[]>;
  counts: Record<RestockStatus, number>;
  /** Sum of every suggested quantity. */
  pieces: number;
};

/** P, M, G… in the store's order, then numbers (38, 40), then the rest. */
export function compareSizes(a: string, b: string): number {
  const rank = (size: string) => {
    const index = (SIZE_ORDER as readonly string[]).indexOf(size.toUpperCase());
    return index === -1 ? SIZE_ORDER.length : index;
  };
  return rank(a) - rank(b) || a.localeCompare(b, "pt-BR", { numeric: true });
}

/** "BRANCO · M"; only what the shopper can pick. */
export function variantLabel(color: string, size: string): string {
  if (isSimpleVariant(color, size)) return "Único";
  if (isColorlessVariant(color)) return size;
  return size === "U" ? color : `${color} · ${size}`;
}

function compareLines(a: RestockLine, b: RestockLine): number {
  return a.color.localeCompare(b.color, "pt-BR") || compareSizes(a.size, b.size);
}

const keyOf = (productId: string, color: string, size: string) =>
  JSON.stringify([productId, color.trim().toLowerCase(), size.trim().toLowerCase()]);

export function buildRestockReport(variants: RestockVariant[], sales: RestockSale[]): RestockReport {
  const ids = new Set(variants.map((v) => v.id));
  const byKey = new Map(variants.map((v) => [keyOf(v.productId, v.color, v.size), v.id]));
  const soldByVariant = new Map<string, number>();
  const soldByProduct = new Map<string, number>();
  for (const sale of sales) {
    if (sale.productId) {
      soldByProduct.set(sale.productId, (soldByProduct.get(sale.productId) ?? 0) + sale.qty);
    }
    // A variation removed and added again has a new id; its old sales
    // still count for the same colour and size.
    const id =
      sale.variantId && ids.has(sale.variantId)
        ? sale.variantId
        : sale.productId
          ? byKey.get(keyOf(sale.productId, sale.color ?? "", sale.size ?? ""))
          : undefined;
    if (id) soldByVariant.set(id, (soldByVariant.get(id) ?? 0) + sale.qty);
  }

  const maps: Record<RestockStatus, Map<string, RestockProduct>> = {
    acabou: new Map(),
    acabando: new Map(),
    zerado: new Map(),
  };
  const counts: Record<RestockStatus, number> = { acabou: 0, acabando: 0, zerado: 0 };
  let pieces = 0;
  for (const variant of variants) {
    const sold = soldByVariant.get(variant.id) ?? 0;
    const status: RestockStatus | null =
      variant.stock <= 0 ? (sold > 0 ? "acabou" : "zerado") : variant.stock < sold ? "acabando" : null;
    if (!status) continue;
    const buy = status === "zerado" ? null : sold - Math.max(0, variant.stock);
    counts[status] += 1;
    pieces += buy ?? 0;
    const product = maps[status].get(variant.productId) ?? {
      id: variant.productId,
      name: variant.product,
      image: variant.image,
      sold: soldByProduct.get(variant.productId) ?? 0,
      lines: [],
    };
    product.lines.push({ ...variant, sold, status, buy });
    maps[status].set(variant.productId, product);
  }

  const buyOf = (product: RestockProduct) => product.lines.reduce((sum, line) => sum + (line.buy ?? 0), 0);
  const sorted = (map: Map<string, RestockProduct>) =>
    [...map.values()]
      .map((product) => ({
        ...product,
        lines: product.lines.sort(compareLines),
      }))
      // What sells most comes first.
      .sort(
        (a, b) => buyOf(b) - buyOf(a) || b.sold - a.sold || a.name.localeCompare(b.name, "pt-BR"),
      );
  return {
    groups: {
      acabou: sorted(maps.acabou),
      acabando: sorted(maps.acabando),
      zerado: sorted(maps.zerado),
    },
    counts,
    pieces,
  };
}

/** The shopping list as plain text, to paste in a message to the supplier:
 * one block per product, only what has a quantity. */
export function restockListText(report: RestockReport): string {
  const products = new Map<string, { name: string; lines: RestockLine[] }>();
  for (const product of [...report.groups.acabou, ...report.groups.acabando]) {
    const entry = products.get(product.id) ?? { name: product.name, lines: [] };
    entry.lines.push(...product.lines);
    products.set(product.id, entry);
  }
  return [...products.values()]
    .map(({ name, lines }) =>
      [name, ...lines.sort(compareLines).map((line) => `- ${variantLabel(line.color, line.size)}: ${line.buy} un.`)].join("\n"),
    )
    .join("\n\n");
}
