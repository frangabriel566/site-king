import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { createTestDb } from "./support/d1";

/** Reposição: each variation's stock against what it sold, site + store. */

const state = vi.hoisted(() => ({ db: null as unknown as Db }));
vi.mock("@/lib/db", async () => ({ getDb: () => state.db, schema: await import("@/lib/db/schema") }));

const { getRestockReport } = await import("@/lib/data/restock");
const { compareSizes, resolveRestockRange, restockListText } = await import("@/lib/reports/restock");

const id = (prefix: string, n: number) => `${prefix.repeat(8)}-3333-4000-a000-00000000000${n}`;
const POLO = id("a", 1);
const CAP = id("a", 2);
const DELETED = id("a", 3);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db: state.db, dispose } = await createTestDb());
  const db = state.db;
  await db.insert(schema.categories).values([{ id: id("c", 1), name: "Polo", slug: "polo-teste" }]);
  await db.insert(schema.products).values([
    { id: POLO, name: "Polo", slug: "polo-rep", price: 75, status: "active", category_id: id("c", 1) },
    { id: CAP, name: "Boné", slug: "bone-rep", price: 60, status: "active" },
    { id: DELETED, name: "Apagado", slug: "apagado-rep", price: 60, status: "archived", deleted_at: daysAgo(1) },
  ]);
  const variant = (n: number, product_id: string, color: string, size: string, stock: number) => ({
    id: id("b", n), product_id, color, size, stock,
  });
  await db.insert(schema.product_variants).values([
    variant(1, POLO, "Branco", "G", 1),
    variant(2, POLO, "Branco", "M", 0),
    variant(3, POLO, "Branco", "P", 0),
    variant(4, POLO, "Preto", "M", 10),
    variant(5, CAP, "Padrão", "U", 0),
    variant(6, DELETED, "Preto", "M", 0),
    { ...variant(7, POLO, "Verde", "M", 0), archived_at: daysAgo(1) },
  ]);
  const order = (n: number, status: "paid" | "pending" | "canceled", created_at: string) => ({
    id: id("d", n), order_number: 9000 + n, status, created_at,
  });
  await db.insert(schema.orders).values([
    order(1, "paid", daysAgo(2)),
    order(2, "pending", daysAgo(2)),
    order(3, "canceled", daysAgo(2)),
    order(4, "paid", daysAgo(45)),
  ]);
  const item = (order_id: string, variant_id: string | null, color: string, size: string, qty: number, product_id = POLO) => ({
    order_id, variant_id, product_id, name: "x", color, size, qty, unit_price: 1,
  });
  await db.insert(schema.order_items).values([
    item(id("d", 1), id("b", 2), "Branco", "M", 3),
    item(id("d", 1), id("b", 1), "Branco", "G", 4),
    item(id("d", 1), id("b", 4), "Preto", "M", 2),
    item(id("d", 2), id("b", 2), "Branco", "M", 50),
    item(id("d", 3), id("b", 2), "Branco", "M", 50),
    item(id("d", 4), id("b", 2), "Branco", "M", 20),
  ]);
  const sale = (n: number, canceled_at: string | null) => ({
    id: id("e", n), sale_number: 9000 + n, payment_method: "pix" as const, subtotal: 1, total: 1, canceled_at,
    created_at: daysAgo(1),
  });
  await db.insert(schema.store_sales).values([sale(1, null), sale(2, daysAgo(1))]);
  await db.insert(schema.store_sale_items).values([
    // The old, removed row of the same colour and size.
    { sale_id: id("e", 1), variant_id: null, product_id: POLO, name: "x", color: "branco", size: "M", qty: 2, unit_price: 1 },
    { sale_id: id("e", 2), variant_id: id("b", 2), product_id: POLO, name: "x", color: "Branco", size: "M", qty: 70, unit_price: 1 },
  ]);
}, 60_000);

afterAll(async () => {
  await dispose?.();
});

describe("reposição", () => {
  it("separa o que acabou, o que vai acabar e o zerado sem venda", async () => {
    const { report } = await getRestockReport("30");
    expect(report.groups.acabou).toHaveLength(1);
    const [polo] = report.groups.acabou;
    // 3 no site + 2 na loja; pendente, cancelado, desfeito e antigo fora.
    expect(polo.lines.map((l) => [l.color, l.size, l.sold, l.stock, l.buy])).toEqual([["Branco", "M", 5, 0, 5]]);
    expect(polo.sold).toBe(11);
    expect(report.groups.acabando[0].lines.map((l) => [l.size, l.sold, l.stock, l.buy])).toEqual([["G", 4, 1, 3]]);
    expect(report.groups.zerado.map((p) => [p.name, p.lines.map((l) => [l.size, l.buy])])).toEqual([
      ["Polo", [["P", null]]],
      ["Boné", [["U", null]]],
    ]);
    expect(report.counts).toEqual({ acabou: 1, acabando: 1, zerado: 2 });
    expect(report.pieces).toBe(8);
    expect(restockListText(report)).toBe("Polo\n- Branco · M: 5 un.\n- Branco · G: 3 un.");
  });

  it("período maior alcança vendas mais antigas", async () => {
    const { report } = await getRestockReport("60");
    expect(report.groups.acabou[0].lines[0].sold).toBe(25);
  });

  it("filtra por categoria", async () => {
    const { report } = await getRestockReport("30", "polo-teste");
    expect(report.groups.zerado.map((p) => p.name)).toEqual(["Polo"]);
  });

  it("período inválido vira 30 dias e tamanhos seguem a ordem da loja", () => {
    expect(resolveRestockRange("abc")).toBe("30");
    expect(resolveRestockRange("toString")).toBe("30");
    expect(["40", "GG", "P", "38", "M", "G"].sort(compareSizes)).toEqual(["P", "M", "G", "GG", "38", "40"]);
  });
});
