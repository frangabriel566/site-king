import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/lib/db/schema";
import type { Db } from "@/lib/db";
import { createTestDb } from "./support/d1";

/** Sale alerts: the message the owner gets, and that a broken Telegram
 * never breaks the sale. */

const state = vi.hoisted(() => ({ db: null as unknown as Db }));
vi.mock("@/lib/db", async () => ({
  getDb: () => state.db,
  schema: await import("@/lib/db/schema"),
}));

const { notifyOrder } = await import("@/lib/notify/telegram");

const ORDER = "cccccccc-0000-4000-a000-000000000001";
let dispose: () => Promise<void>;
const sent: { url: string; body: { chat_id: string; text: string } }[] = [];

beforeAll(async () => {
  ({ db: state.db, dispose } = await createTestDb());
  await state.db.insert(schema.orders).values({
    id: ORDER,
    order_number: 152,
    status: "pending",
    subtotal: 60,
    shipping: 10.91,
    total: 70.91,
    payment_method: "mercadopago",
    customer_snapshot: { name: "Maria <Silva>" },
    shipping_address: {
      cep: "64073115", street: "Rua A", number: "1", district: "Uruguai", city: "Teresina", state: "PI",
    },
  });
  await state.db.insert(schema.order_items).values({
    order_id: ORDER, name: "Boné Polo Ralph", color: "Verde Militar", size: "U", unit_price: 60, qty: 1,
  });
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true, result: {} }));
  });
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await dispose?.();
});

describe("notifyOrder", () => {
  it("does nothing without the Cloudflare variables", async () => {
    await notifyOrder(ORDER, "created");
    expect(sent).toHaveLength(0);
  });

  it("sends the order to every chat", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123:abc");
    vi.stubEnv("TELEGRAM_CHAT_ID", "111, 222");
    await notifyOrder(ORDER, "created");
    expect(sent.map((s) => s.body.chat_id)).toEqual(["111", "222"]);
    const text = sent[0].body.text;
    expect(sent[0].url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(text).toContain("Novo pedido no site — #152");
    expect(text).toContain("1x Boné Polo Ralph (Verde Militar)");
    expect(text).toContain("Maria &lt;Silva&gt; — Teresina/PI");
    expect(text).toMatch(/70,91/);
    expect(text).toContain(`/admin/pedidos/${ORDER}`);
  });

  it("announces the payment", async () => {
    sent.length = 0;
    await notifyOrder(ORDER, "paid");
    expect(sent[0].body.text).toContain("Pagamento aprovado — pedido #152");
  });

  it("never throws when Telegram fails", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    await expect(notifyOrder(ORDER, "paid")).resolves.toBeUndefined();
  });
});
