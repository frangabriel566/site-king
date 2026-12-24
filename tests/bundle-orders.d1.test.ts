import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { createTestDb } from "./support/d1";

/** "Leve 3 por R$ 100", on every door an order comes in through. */

const state = vi.hoisted(() => ({ db: null as unknown as Db }));

vi.mock("@/lib/db", async () => ({
  getDb: () => state.db,
  schema: await import("@/lib/db/schema"),
}));
vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: async () => null,
  requireAdmin: async () => undefined,
  requireAdminPage: async () => undefined,
}));
// Open the checkout here (in production it follows Admin → Integrações).
vi.mock("@/lib/sales-mode", () => ({
  getSalesMode: () => ({ freightQuotes: true, checkoutOpen: true }),
}));
// Melhor Envio stands in with two fixed options; the quote's own rules
// (CEP, weights, errors) are the route's and the client's business.
const QUOTES = [
  { serviceId: 1, name: "PAC", company: "Correios", companyPicture: null, price: 25.5, deliveryDays: 7 },
  { serviceId: 2, name: "SEDEX", company: "Correios", companyPicture: null, price: 48.9, deliveryDays: 3 },
];
vi.mock("@/lib/shipping/quote", () => ({
  quoteFreight: async (cep: string) => ({ ok: true, cep, quotes: QUOTES }),
}));

const { createWhatsAppOrderAction } = await import("@/lib/actions/whatsapp-orders");
const { ensureBundleTable } = await import("@/lib/db/ensure-bundle-table");
const { confirmWhatsAppOrder } = await import("@/lib/orders/whatsapp");
const { reviseCartItems } = await import("@/lib/data/checkout");
const { createOrderAction } = await import("@/lib/actions/checkout");

const { product_bundles, products, product_variants, site_settings, coupons, orders } = schema;

const P1 = "aaaaaaaa-0000-4000-a000-000000000001";
const P2 = "aaaaaaaa-0000-4000-a000-000000000002";
const V1 = "bbbbbbbb-0000-4000-a000-000000000001";
const V2 = "bbbbbbbb-0000-4000-a000-000000000002";
const C1 = "bbbbbbbb-0000-4000-a000-000000000003";
const C2 = "bbbbbbbb-0000-4000-a000-000000000004";
const THRESHOLD = 399;

let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db: state.db, dispose } = await createTestDb());
  const db = state.db;
  await db.insert(products).values([
    { id: P1, name: "Moletom", slug: "moletom", price: 45, status: "active" },
    { id: P2, name: "Camiseta", slug: "camiseta", price: 120, status: "active" },
  ]);
  await db.insert(product_variants).values([
    { id: V1, product_id: P1, color: "Preto", size: "M", stock: 50 },
    { id: V2, product_id: P2, color: "Branco", size: "G", stock: 50 },
  ]);
  await db.insert(product_variants).values([
    { id: C1, product_id: P1, color: "Verde", size: "M", stock: 50 },
    { id: C2, product_id: P1, color: "Azul", size: "G", stock: 50 },
  ]);
  // The live database doesn't have the table yet: the app creates it.
  await (db as unknown as { $client: D1Database }).$client.prepare("DROP TABLE product_bundles").run();
  await ensureBundleTable();
  await db.insert(product_bundles).values({ product_id: P1, qty: 3, price: 100 });
  await db.insert(site_settings).values({
    id: 1,
    store_name: "GC Concept",
    whatsapp: "5511999999999",
    free_shipping_threshold: THRESHOLD,
  });
  await db.insert(coupons).values([
    { code: "DEZ", type: "percent", value: 10 },
    { code: "FRETE", type: "fixed", value: 0, free_shipping: true },
  ]);
});

afterAll(async () => {
  await dispose?.();
});

function messageOf(url: string): string {
  return decodeURIComponent(new URL(url).searchParams.get("text") ?? "");
}

async function recorded(orderId: string) {
  const row = await state.db.query.orders.findFirst({
    where: eq(orders.id, orderId),
    with: { order_items: true },
  });
  expect(row).toBeTruthy();
  return row!;
}

// CPF de teste válido (dígitos verificadores corretos).
const CPF = "529.982.247-25";

const CONTACT = { name: "Ana Souza", email: "cliente@teste.com", phone: "(11) 98888-7777" };

const ADDRESS = {
  cep: "01310-100",
  street: "Avenida Paulista",
  number: "1000",
  complement: "",
  district: "Bela Vista",
  city: "São Paulo",
  state: "SP",
};

const THREE = [V1, C1, C2].map((variantId) => ({ variantId, qty: 1 }));
const linesTotal = (rows: { unit_price: number; qty: number }[]) =>
  Math.round(rows.reduce((sum, row) => sum + row.unit_price * row.qty, 0) * 100) / 100;

describe("leve 3 por R$ 100", () => {
  it("pedido do WhatsApp: 3 cores custam 100, e a venda baixa o estoque", async () => {
    const result = await createWhatsAppOrderAction({ items: THREE, customerName: "Ana" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const order = await recorded(result.orderId);
    expect(order).toMatchObject({ subtotal: 100, total: 100 });
    expect(linesTotal(order.order_items)).toBe(100);
    expect(messageOf(result.url)).toMatch(/100,00/);
    await confirmWhatsAppOrder(result.orderId);
    const stock = await state.db.query.product_variants.findMany({
      where: eq(product_variants.product_id, P1),
    });
    expect(stock.map((v) => v.stock)).toEqual([49, 49, 49]);
  });

  it("4 da mesma cor: 100 + uma no preço normal, com cupom por cima", async () => {
    const result = await createWhatsAppOrderAction({
      items: [{ variantId: V1, qty: 4 }],
      couponCode: "DEZ",
      customerName: "Ana",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const order = await recorded(result.orderId);
    expect(order).toMatchObject({ subtotal: 145, discount: 14.5, total: 130.5 });
    expect(linesTotal(order.order_items)).toBe(145);
    expect(order.order_items.reduce((sum, row) => sum + row.qty, 0)).toBe(4);
    await confirmWhatsAppOrder(result.orderId);
    const variant = await state.db.query.product_variants.findFirst({ where: eq(product_variants.id, V1) });
    expect(variant?.stock).toBe(45);
  });

  it("checkout: a mesma conta, com outro produto na sacola", async () => {
    const items = [...THREE, { variantId: V2, qty: 1 }];
    expect((await reviseCartItems(items)).subtotal).toBe(220);
    const result = await createOrderAction({
      address: ADDRESS,
      contact: CONTACT,
      document: CPF,
      method: "whatsapp",
      freight: { serviceId: 1, expectedPrice: 25.5 },
      items,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const order = await recorded(result.orderId);
    expect(order).toMatchObject({ subtotal: 220, total: 245.5 });
    expect(linesTotal(order.order_items)).toBe(220);
  });
});
