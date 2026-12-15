import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { createTestDb } from "./support/d1";
import { adminOrderStatusLabel } from "@/lib/constants";

/** An order from the site's checkout that ends on WhatsApp is a WhatsApp
 * order for the panel: in the tab, in the menu's badge, with that label. */

const state = vi.hoisted(() => ({ db: null as unknown as Db }));
vi.mock("@/lib/db", async () => ({
  getDb: () => state.db,
  schema: await import("@/lib/db/schema"),
}));
vi.mock("@/lib/auth/guards", () => ({
  getCurrentUser: async () => null,
  requireAdminPage: async () => ({ id: "admin", role: "admin" }),
}));

const { countPendingWhatsAppOrders, getWhatsAppOrdersAdmin } = await import(
  "@/lib/data/whatsapp-orders"
);
const { getAllOrdersAdmin } = await import("@/lib/data/orders");

let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db: state.db, dispose } = await createTestDb());
  const base = { subtotal: 75, total: 75 };
  for (const order of [
    { order_number: 27, status: "pending", payment_method: "whatsapp", customer_snapshot: { name: "Francisco Teste" } },
    { order_number: 28, status: "pending", payment_method: "mercadopago" },
    { order_number: 29, status: "pending", payment_method: null },
    { order_number: 30, status: "paid", payment_method: "whatsapp" },
    {
      order_number: 31,
      status: "aguardando_whatsapp",
      payment_method: "whatsapp",
      code: "GC0001",
      expires_at: "2999-01-01T00:00:00.000Z",
    },
  ] as const) {
    await state.db.insert(schema.orders).values({ ...base, ...order });
  }
});

afterAll(async () => {
  await dispose?.();
});

const numbers = (list: { order_number: number }[]) => list.map((o) => o.order_number).sort();

describe("pedido do checkout finalizado no WhatsApp", () => {
  it("conta no selo do menu, com os da compra direta", async () => {
    expect(await countPendingWhatsAppOrders()).toBe(2);
  });

  it("aparece na aba Pedidos WhatsApp e é achado pelo número", async () => {
    expect(numbers(await getWhatsAppOrdersAdmin())).toEqual([27, 31]);
    expect(numbers(await getWhatsAppOrdersAdmin({ filter: "confirmados" }))).toEqual([30]);
    expect(numbers(await getWhatsAppOrdersAdmin({ search: "#27" }))).toEqual([27]);
    expect(numbers(await getWhatsAppOrdersAdmin({ search: "gc0001" }))).toEqual([31]);
    expect(numbers(await getWhatsAppOrdersAdmin({ search: "francisco" }))).toEqual([27]);
  });

  it("Pedidos só tem os do site, em qualquer status", async () => {
    expect(numbers(await getAllOrdersAdmin())).toEqual([28, 29]);
    expect(numbers(await getAllOrdersAdmin({ status: "pending" }))).toEqual([28, 29]);
    expect(numbers(await getAllOrdersAdmin({ status: "paid" }))).toEqual([]);
    expect(numbers(await getAllOrdersAdmin({ search: "27" }))).toEqual([]);
  });

  it("todo pedido está em uma lista só", async () => {
    const site = numbers(await getAllOrdersAdmin());
    const whatsapp = numbers(await getWhatsAppOrdersAdmin({ filter: "todos" }));
    expect(whatsapp).toEqual([27, 30, 31]);
    expect([...site, ...whatsapp].sort()).toEqual([27, 28, 29, 30, 31]);
  });

  it("o selo diz Aguardando WhatsApp só nos do WhatsApp", () => {
    expect(adminOrderStatusLabel({ status: "pending", payment_method: "whatsapp" })).toBe("Aguardando WhatsApp");
    expect(adminOrderStatusLabel({ status: "pending", payment_method: "mercadopago" })).toBe("Aguardando pagamento");
  });
});
