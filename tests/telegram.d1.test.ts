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
// Photo store: thumbnails of our uploads, read straight from storage.
const photos = vi.hoisted(() => new Map<string, string>());
vi.mock("@/lib/storage", () => ({
  getObject: async (key: string) =>
    photos.has(key)
      ? { body: new Response(photos.get(key)).body, contentType: "image/webp" }
      : null,
}));

const { notifyOrder } = await import("@/lib/notify/telegram");

const ORDER = "cccccccc-0000-4000-a000-000000000001";
let dispose: () => Promise<void>;
type Sent = { url: string; body: Record<string, string>; files: Record<string, Blob> };
const sent: Sent[] = [];

async function recordFetch(url: string, init: { body: string | FormData }) {
  if (init.body instanceof FormData) {
    const body: Record<string, string> = {};
    const files: Record<string, Blob> = {};
    for (const [name, value] of init.body) {
      if (typeof value === "string") body[name] = value;
      else files[name] = value;
    }
    sent.push({ url, body, files });
  } else {
    sent.push({ url, body: JSON.parse(init.body), files: {} });
  }
  return new Response(JSON.stringify({ ok: true, result: {} }));
}

const PHOTO_ORDER = "cccccccc-0000-4000-a000-000000000002";
const ALBUM_ORDER = "cccccccc-0000-4000-a000-000000000003";
const CAMISA = "dddddddd-0000-4000-a000-000000000001";
const BERMUDA = "dddddddd-0000-4000-a000-000000000002";
const CAMISA_PRETA = "eeeeeeee-0000-4000-a000-000000000001";
const CAMISA_PHOTO = "products/aaaaaaaa-0000-4000-a000-000000000001.webp";
const BERMUDA_PHOTO = "products/aaaaaaaa-0000-4000-a000-000000000002.webp";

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

  // Photo orders: a camisa with its colour's photo, a bermuda with only
  // the product's photos (the first one, by position, is the one sent).
  await state.db.insert(schema.products).values([
    { id: CAMISA, slug: "camisa", name: "Camisa Lacoste", price: 90 },
    { id: BERMUDA, slug: "bermuda", name: "Bermuda Jeans", price: 80 },
  ]);
  await state.db.insert(schema.product_variants).values({
    id: CAMISA_PRETA, product_id: CAMISA, color: "Preta", size: "M", image_url: `/img/${CAMISA_PHOTO}`,
  });
  await state.db.insert(schema.product_images).values([
    { product_id: BERMUDA, url: "https://example.com/bermuda-2.jpg", position: 2 },
    { product_id: BERMUDA, url: `/img/${BERMUDA_PHOTO}`, position: 0 },
  ]);
  photos.set(CAMISA_PHOTO.replace(".webp", ".sm.webp"), "camisa-thumb");
  photos.set(BERMUDA_PHOTO, "bermuda-full");
  for (const id of [PHOTO_ORDER, ALBUM_ORDER]) {
    await state.db.insert(schema.orders).values({
      id, order_number: id === PHOTO_ORDER ? 153 : 154, status: "pending",
      subtotal: 90, shipping: 0, total: 90, payment_method: "mercadopago",
    });
  }
  await state.db.insert(schema.order_items).values([
    { order_id: PHOTO_ORDER, product_id: CAMISA, variant_id: CAMISA_PRETA, name: "Camisa Lacoste", color: "Preta", size: "M", unit_price: 90, qty: 1 },
    { order_id: ALBUM_ORDER, product_id: CAMISA, variant_id: CAMISA_PRETA, name: "Camisa Lacoste", color: "Preta", size: "M", unit_price: 90, qty: 1 },
    { order_id: ALBUM_ORDER, product_id: BERMUDA, name: "Bermuda Jeans", color: "Azul", size: "40", unit_price: 80, qty: 1 },
  ]);
  vi.stubGlobal("fetch", recordFetch);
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
    expect(sent[0].body.text).toContain("Nova venda no site — pedido #152");
  });

  it("sends the piece's photo with the order as its caption", async () => {
    sent.length = 0;
    vi.stubEnv("TELEGRAM_CHAT_ID", "111");
    await notifyOrder(PHOTO_ORDER, "paid");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://api.telegram.org/bot123:abc/sendPhoto");
    expect(sent[0].body.chat_id).toBe("111");
    expect(sent[0].body.caption).toContain("1x Camisa Lacoste (Preta · M)");
    expect(sent[0].body.parse_mode).toBe("HTML");
    expect(await sent[0].files.photo.text()).toBe("camisa-thumb");
  });

  it("sends an album when several pieces were bought", async () => {
    sent.length = 0;
    await notifyOrder(ALBUM_ORDER, "paid");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://api.telegram.org/bot123:abc/sendMediaGroup");
    const media = JSON.parse(sent[0].body.media) as { media: string; caption?: string }[];
    expect(media.map((m) => m.media)).toEqual(["attach://foto0", "attach://foto1"]);
    expect(media[0].caption).toContain("1x Bermuda Jeans (Azul · 40)");
    expect(media[1].caption).toBeUndefined();
    expect(await sent[0].files.foto0.text()).toBe("camisa-thumb");
    // No thumbnail stored: the full-size photo goes.
    expect(await sent[0].files.foto1.text()).toBe("bermuda-full");
  });

  it("falls back to the text alert when the photo is refused", async () => {
    sent.length = 0;
    vi.stubGlobal("fetch", async (url: string, init: { body: string | FormData }) => {
      if (url.endsWith("/sendPhoto")) {
        return new Response(JSON.stringify({ ok: false, description: "wrong file" }));
      }
      return recordFetch(url, init);
    });
    await notifyOrder(PHOTO_ORDER, "paid");
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://api.telegram.org/bot123:abc/sendMessage");
    expect(sent[0].body.text).toContain("Camisa Lacoste");
    vi.stubGlobal("fetch", recordFetch);
  });

  it("never throws when Telegram fails", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    await expect(notifyOrder(ORDER, "paid")).resolves.toBeUndefined();
  });
});
