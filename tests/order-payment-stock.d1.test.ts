import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { createTestDb } from "./support/d1";

/** O pagamento vale uma vez só, e cancelar uma venda devolve as peças. */

const state = vi.hoisted(() => ({ db: null as unknown as Db, alerts: 0, emails: 0 }));

vi.mock("@/lib/db", async () => ({ getDb: () => state.db, schema: await import("@/lib/db/schema") }));
vi.mock("@/lib/auth/guards", () => ({ requireAdmin: async () => undefined }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/notify/telegram", () => ({ notifyOrder: async () => void (state.alerts += 1) }));
vi.mock("@/lib/email", () => ({ sendOrderConfirmationEmail: async () => void (state.emails += 1) }));

const { reconcileMercadoPagoPayment } = await import("@/lib/payments/reconcile");
const { updateOrderStatusAction } = await import("@/lib/actions/orders");
const { products, product_variants, orders, order_items } = schema;

const P = "aaaaaaaa-0000-4000-a000-000000000001";
const V = "bbbbbbbb-0000-4000-a000-000000000001";
const O = "cccccccc-0000-4000-a000-000000000001";

let dispose: () => Promise<void>;
beforeAll(async () => {
  ({ db: state.db, dispose } = await createTestDb());
  await state.db.insert(products).values({ id: P, name: "Polo", slug: "polo", price: 95, status: "active" });
  await state.db.insert(product_variants).values({ id: V, product_id: P, color: "Preto", size: "M", stock: 5 });
});
afterAll(async () => dispose?.());

beforeEach(async () => {
  state.alerts = state.emails = 0;
  await state.db.delete(order_items);
  await state.db.delete(orders);
  await state.db.update(product_variants).set({ stock: 5 });
  await state.db.insert(orders).values({
    id: O, order_number: 1, status: "pending", subtotal: 190, total: 190, payment_method: "mercadopago",
    customer_snapshot: { name: "Ana", email: "ana@teste.com", phone: "86999991234" },
  });
  await state.db.insert(order_items).values({ order_id: O, product_id: P, variant_id: V, name: "Polo", unit_price: 95, qty: 2 });
});

const stock = async () =>
  (await state.db.query.product_variants.findFirst({ where: eq(product_variants.id, V) }))!.stock;
const approved = { id: 77, status: "approved", external_reference: O };
const setStatus = (status: string) => updateOrderStatusAction({ order_id: O, status, tracking_code: "" });

describe("pagamento aprovado", () => {
  it("aviso do Mercado Pago e volta do cliente ao mesmo tempo: uma baixa, um aviso, um e-mail", async () => {
    const outcomes = await Promise.all([
      reconcileMercadoPagoPayment(approved),
      reconcileMercadoPagoPayment(approved),
    ]);
    expect([...outcomes].sort()).toEqual(["already_paid", "paid"]);
    expect(await stock()).toBe(3);
    expect(state.alerts).toBe(1);
    expect(state.emails).toBe(1);
  });
});

describe("cancelar no painel", () => {
  it("devolve as peças de uma venda paga, uma vez só; voltar a Pago baixa de novo", async () => {
    await reconcileMercadoPagoPayment(approved);
    expect(await stock()).toBe(3);

    const canceled = await setStatus("canceled");
    expect(canceled).toEqual({ ok: true, message: "Pedido cancelado. 2 peças voltaram ao estoque." });
    expect(await stock()).toBe(5);

    await setStatus("canceled");
    expect(await stock()).toBe(5);

    await setStatus("paid");
    expect(await stock()).toBe(3);
  });

  it("pedido que nunca foi pago não mexe no estoque", async () => {
    expect(await setStatus("canceled")).toEqual({ ok: true, message: undefined });
    expect(await stock()).toBe(5);
  });
});
