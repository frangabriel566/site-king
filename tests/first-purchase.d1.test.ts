import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { createTestDb } from "./support/d1";

/** "Primeira compra": applied by itself, by CPF or phone, once. */

const state = vi.hoisted(() => ({ db: null as unknown as Db, ip: 0 }));
vi.mock("@/lib/db", async () => ({ getDb: () => state.db, schema: await import("@/lib/db/schema") }));
vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: async () => null,
  requireAdmin: async () => undefined,
  requireAdminPage: async () => undefined,
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "cf-connecting-ip": String(state.ip) }) }));
vi.mock("@/lib/sales-mode", () => ({ getSalesMode: () => ({ freightQuotes: true, checkoutOpen: true }) }));
vi.mock("@/lib/shipping/quote", () => ({
  quoteFreight: async (cep: string) => ({
    ok: true,
    cep,
    quotes: [{ serviceId: 1, name: "PAC", company: "Correios", companyPicture: null, price: 20, deliveryDays: 7 }],
  }),
}));

const { createOrderAction, getFirstPurchaseDiscountAction } = await import("@/lib/actions/checkout");
const { applyFirstPurchaseAction, checkFirstPurchaseAction, confirmWhatsAppOrderAction, createWhatsAppOrderAction } =
  await import("@/lib/actions/whatsapp-orders");
const { evaluateCoupon, evaluateCouponOffer } = await import("@/lib/data/coupons");
const { FIRST_PURCHASE_CODE } = await import("@/lib/coupons/first-purchase");

const { coupons, order_items, orders, product_variants, products, site_settings, store_customers, store_sales } = schema;
const P = "aaaaaaaa-4444-4000-a000-000000000001";
const V = "bbbbbbbb-4444-4000-a000-000000000001";
const CPF = "529.982.247-25";
const OTHER_CPF = "111.444.777-35";
const PHONE = "(86) 99999-1234";
const items = [{ variantId: V, qty: 1 }];

let dispose: () => Promise<void>;
beforeAll(async () => {
  ({ db: state.db, dispose } = await createTestDb());
  await state.db.insert(products).values({ id: P, name: "Polo", slug: "polo-fp", price: 100, status: "active" });
  await state.db.insert(product_variants).values({ id: V, product_id: P, color: "Branco", size: "M", stock: 50 });
  await state.db.insert(site_settings).values({ id: 1, store_name: "GC Concept", whatsapp: "5586999999999" });
}, 60_000);
afterAll(async () => {
  await dispose?.();
});
beforeEach(async () => {
  state.ip += 1;
  await state.db.delete(order_items);
  await state.db.delete(orders);
  await state.db.delete(store_sales);
  await state.db.delete(store_customers);
  await state.db.delete(coupons);
  await state.db.insert(coupons).values([
    { code: FIRST_PURCHASE_CODE, type: "percent", value: 5 },
    { code: "DEZ", type: "percent", value: 10 },
  ]);
});

const buy = (over: Partial<Parameters<typeof createOrderAction>[0]> = {}, phone = PHONE) =>
  createOrderAction({
    address: { cep: "64145-000", street: "Rua A", number: "1", complement: "", district: "Centro", city: "Porto", state: "PI" },
    contact: { name: "Ana Souza", email: "ana@teste.com", phone },
    document: CPF,
    method: "whatsapp",
    freight: { serviceId: 1, expectedPrice: 20 },
    items,
    ...over,
  });
async function order(result: Awaited<ReturnType<typeof buy>>) {
  if (!result.ok) throw new Error(result.message);
  return (await state.db.query.orders.findFirst({ where: eq(orders.id, result.orderId) }))!;
}
const pay = (id: string, status: "paid" | "canceled" = "paid") =>
  state.db.update(orders).set({ status }).where(eq(orders.id, id));
const preview = (document = CPF, phone = PHONE) => getFirstPurchaseDiscountAction({ document, phone }, items);

describe("primeira compra no checkout", () => {
  it("entra sozinho e o pedido cobra o que o resumo mostrou", async () => {
    expect(await preview()).toMatchObject({ code: FIRST_PURCHASE_CODE, discount: 5 });
    const row = await order(await buy({ firstPurchaseShown: true }));
    expect([row.coupon_code, row.discount, row.total]).toEqual([FIRST_PURCHASE_CODE, 5, 115]);
  });

  it("não vale de novo com o mesmo CPF nem com o mesmo telefone", async () => {
    await pay((await order(await buy())).id);
    expect(await preview()).toBeNull();
    expect(await preview(CPF, "(11) 98888-0000")).toBeNull();
    expect(await preview(OTHER_CPF, PHONE)).toBeNull();
    expect(await preview(OTHER_CPF, "(11) 98888-0000")).not.toBeNull();
    expect((await order(await buy())).discount).toBe(0);
  });

  it("se deixou de valer depois de mostrado, avisa em vez de cobrar mais", async () => {
    await pay((await order(await buy())).id);
    expect(await buy({ firstPurchaseShown: true })).toMatchObject({ ok: false, firstPurchaseRejected: true });
  });

  it("pedido não pago ou cancelado não conta como compra", async () => {
    const first = await order(await buy());
    expect(await preview()).not.toBeNull();
    await pay(first.id, "canceled");
    expect(await preview()).not.toBeNull();
  });

  it("compra na loja física conta pelo telefone, e a desfeita não", async () => {
    const id = crypto.randomUUID();
    await state.db.insert(store_customers).values({ id, name: "Ana", phone: "86999991234" });
    const sale = { customer_id: id, payment_method: "pix" as const, subtotal: 1, total: 1 };
    await state.db.insert(store_sales).values({ ...sale, sale_number: 1, canceled_at: "2026-12-01T00:00:00.000Z" });
    expect(await preview()).not.toBeNull();
    await state.db.insert(store_sales).values({ ...sale, sale_number: 2 });
    expect(await preview()).toBeNull();
  });

  it("acha o telefone gravado com máscara ou +55", async () => {
    for (const phone of ["(86) 99999-1234", "+55 86 99999-1234"]) {
      await state.db.delete(orders);
      await state.db.insert(orders).values({ order_number: 1, status: "paid", customer_snapshot: { phone } });
      expect(await preview()).toBeNull();
    }
  });

  it("o cupom do cliente fica no lugar, sem somar", async () => {
    const row = await order(await buy({ couponCode: "DEZ" }));
    expect([row.coupon_code, row.discount]).toEqual(["DEZ", 10]);
  });

  it("desligado, não entra; digitado, é recusado", async () => {
    expect(await evaluateCoupon("primeiracompra", 100)).toMatchObject({ ok: false, reason: "FIRST_PURCHASE" });
    expect(await evaluateCouponOffer("PRIMEIRACOMPRA")).toMatchObject({ ok: false, reason: "FIRST_PURCHASE" });
    await state.db.update(coupons).set({ active: false });
    expect(await preview()).toBeNull();
    expect((await order(await buy())).discount).toBe(0);
  });

  it("não deixa testar CPFs em série", async () => {
    for (let i = 0; i < 12; i++) expect(await preview()).not.toBeNull();
    expect(await preview()).toBeNull();
  });
});

describe("primeira compra no pedido do WhatsApp", () => {
  it("a loja digita o telefone, aplica e confirma; na segunda já não oferece", async () => {
    const first = await createWhatsAppOrderAction({ items, couponCode: null, customerName: "Ana" });
    if (!first.ok) throw new Error(first.message);
    const input = { order_id: first.orderId, phone: PHONE };
    expect((await checkFirstPurchaseAction(input)).discount).toContain("5,00");
    expect(await applyFirstPurchaseAction(input)).toEqual({ ok: true });
    expect(await confirmWhatsAppOrderAction(input)).toEqual({ ok: true });
    const row = (await state.db.query.orders.findFirst({ where: eq(orders.id, first.orderId) }))!;
    expect([row.status, row.discount, row.total]).toEqual(["paid", 5, 95]);
    const [coupon] = await state.db.select().from(coupons).where(eq(coupons.code, FIRST_PURCHASE_CODE));
    expect(coupon.used_count).toBe(1);

    const second = await createWhatsAppOrderAction({ items, couponCode: null, customerName: "Ana" });
    if (!second.ok) throw new Error(second.message);
    const again = { order_id: second.orderId, phone: PHONE };
    expect(await checkFirstPurchaseAction(again)).toEqual({ discount: null, alreadyBought: true });
    expect((await applyFirstPurchaseAction(again)).ok).toBe(false);
  });
});
