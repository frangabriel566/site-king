import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb, schema } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { SIMPLE_VARIANT_SIZE, SITE_URL } from "@/lib/constants";
import { keyFromImageUrl, thumbnailKey } from "@/lib/image-url";
import { getObject } from "@/lib/storage";

/**
 * Sale alerts on the owner's phone, through a Telegram bot.
 *
 * Configured in Cloudflare (Workers → site-king → Settings → Variables):
 * - TELEGRAM_BOT_TOKEN (Secret): the token @BotFather gives.
 * - TELEGRAM_CHAT_ID (Text): where to send. Found in Painel → Integrações
 *   → Telegram after sending any message to the bot.
 *   Several chats: separate the ids with commas.
 *
 * Each alert carries the photo of every piece sold (the colour's photo,
 * or the product's first photo): one photo with the order as its caption,
 * or an album when several pieces were bought. If the photos cannot be
 * sent, the plain text alert goes instead — the sale is never lost.
 *
 * Never in the way of a sale: without the variables it does nothing, and
 * any failure (Telegram down, wrong token) is only logged.
 */

export type OrderAlertKind = "created" | "paid";

const TIMEOUT_MS = 4000;
/** Uploading photos takes longer than a text message. */
const PHOTO_TIMEOUT_MS = 10000;
/** Telegram's limits: a caption, and photos in one album. */
const CAPTION_MAX = 1024;
const ALBUM_MAX = 10;

function token(): string | null {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() || null;
}

function chatIds(): string[] {
  return (process.env.TELEGRAM_CHAT_ID ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export function telegramConfigured(): { token: boolean; chat: boolean } {
  return { token: Boolean(token()), chat: chatIds().length > 0 };
}

async function callTelegram<T>(method: string, body?: unknown): Promise<T> {
  const botToken = token();
  if (!botToken) throw new Error("TELEGRAM_BOT_TOKEN ausente");
  const isForm = body instanceof FormData;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), isForm ? PHOTO_TIMEOUT_MS : TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: body ? "POST" : "GET",
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
      signal: controller.signal,
    });
    const data = (await res.json()) as { ok: boolean; result?: T; description?: string };
    if (!data.ok) throw new Error(data.description ?? `Telegram ${res.status}`);
    return data.result as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function sendTelegramMessage(text: string, toChatIds = chatIds()): Promise<void> {
  if (!token() || toChatIds.length === 0) return;
  await Promise.all(
    toChatIds.map((chat_id) =>
      callTelegram("sendMessage", {
        chat_id,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    ),
  );
}

/** A photo for Telegram: our own uploads go as bytes (straight from
 * storage, the 800px thumbnail — no need for Telegram to reach the site);
 * any other address (an external photo) goes as the URL. */
type TelegramPhoto = { file: Blob } | { url: string };

async function loadPhoto(url: string): Promise<TelegramPhoto | null> {
  const key = keyFromImageUrl(url);
  if (!key) return /^https:\/\//.test(url) ? { url } : null;
  const object = (await getObject(thumbnailKey(key))) ?? (await getObject(key));
  if (!object) return null;
  const file = await new Response(object.body).blob();
  return { file: new Blob([file], { type: object.contentType }) };
}

async function sendTelegramPhotos(
  chat_id: string,
  photos: TelegramPhoto[],
  text: string,
): Promise<void> {
  const fitsCaption = text.length <= CAPTION_MAX;
  const caption = fitsCaption ? text : undefined;
  const form = new FormData();
  form.set("chat_id", chat_id);
  const media = photos.map((photo, i) => {
    if ("url" in photo) return photo.url;
    const name = `foto${i}`;
    form.set(name, photo.file, `${name}.${photo.file.type.split("/")[1] || "jpg"}`);
    return `attach://${name}`;
  });

  if (photos.length === 1) {
    form.set("photo", media[0].startsWith("attach://") ? (form.get("foto0") as Blob) : media[0]);
    form.delete("foto0");
    if (caption) {
      form.set("caption", caption);
      form.set("parse_mode", "HTML");
    }
    await callTelegram("sendPhoto", form);
  } else {
    form.set(
      "media",
      JSON.stringify(
        media.map((m, i) => ({
          type: "photo",
          media: m,
          ...(i === 0 && caption ? { caption, parse_mode: "HTML" } : {}),
        })),
      ),
    );
    await callTelegram("sendMediaGroup", form);
  }
  if (!fitsCaption) await sendTelegramMessage(text, [chat_id]);
}

/** The chats that wrote to the bot recently — for the panel's setup card. */
export async function findTelegramChats(): Promise<{ id: string; name: string }[]> {
  type Update = {
    message?: { chat: { id: number; title?: string; first_name?: string; username?: string } };
    my_chat_member?: { chat: { id: number; title?: string; first_name?: string } };
  };
  const updates = await callTelegram<Update[]>("getUpdates");
  const seen = new Map<string, string>();
  for (const update of updates) {
    const chat = update.message?.chat ?? update.my_chat_member?.chat;
    if (!chat) continue;
    const c = chat as { id: number; title?: string; first_name?: string; username?: string };
    seen.set(String(c.id), c.title ?? c.first_name ?? c.username ?? "Chat");
  }
  return [...seen].map(([id, name]) => ({ id, name }));
}

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const METHOD_LABEL: Record<string, string> = {
  mercadopago: "Mercado Pago (site)",
  whatsapp: "WhatsApp",
};

type OrderAlert = { text: string; photoUrls: string[] };

async function buildOrderMessage(orderId: string, kind: OrderAlertKind): Promise<OrderAlert | null> {
  const db = getDb();
  const order = await db.query.orders.findFirst({
    columns: {
      order_number: true,
      code: true,
      total: true,
      shipping: true,
      discount: true,
      coupon_code: true,
      payment_method: true,
      customer_snapshot: true,
      shipping_address: true,
    },
    where: eq(schema.orders.id, orderId),
  });
  if (!order) return null;
  const items = await db
    .select({
      name: schema.order_items.name,
      color: schema.order_items.color,
      size: schema.order_items.size,
      qty: schema.order_items.qty,
      product_id: schema.order_items.product_id,
      variant_image: schema.product_variants.image_url,
    })
    .from(schema.order_items)
    .leftJoin(schema.product_variants, eq(schema.product_variants.id, schema.order_items.variant_id))
    .where(eq(schema.order_items.order_id, orderId));

  // The photo of each piece: its colour's photo, else the product's first.
  const needCover = [
    ...new Set(items.filter((i) => !i.variant_image && i.product_id).map((i) => i.product_id!)),
  ];
  const covers = new Map<string, string>();
  if (needCover.length > 0) {
    const images = await db
      .select({ product_id: schema.product_images.product_id, url: schema.product_images.url })
      .from(schema.product_images)
      .where(inArray(schema.product_images.product_id, needCover))
      .orderBy(asc(schema.product_images.position));
    for (const image of images) {
      if (!covers.has(image.product_id)) covers.set(image.product_id, image.url);
    }
  }
  const photoUrls = [
    ...new Set(
      items
        .map((i) => i.variant_image || (i.product_id ? covers.get(i.product_id) : undefined))
        .filter((url): url is string => Boolean(url)),
    ),
  ].slice(0, ALBUM_MAX);

  const method = order.payment_method ?? "";
  const ref = order.code ? `${order.code}` : `#${order.order_number}`;
  const head =
    kind === "paid"
      ? `✅ <b>Nova venda no site — pedido ${escape(ref)}</b>\n<i>pagamento aprovado</i>`
      : method === "whatsapp"
        ? `💬 <b>Novo pedido pelo WhatsApp — ${escape(ref)}</b>`
        : `🛒 <b>Novo pedido no site — ${escape(ref)}</b>\n<i>aguardando pagamento</i>`;

  const lines = items.map((item) => {
    const variant = [item.color, item.size].filter((v) => v && v !== SIMPLE_VARIANT_SIZE).join(" · ");
    return `• ${item.qty}x ${escape(item.name)}${variant ? ` (${escape(variant)})` : ""}`;
  });

  const customer = order.customer_snapshot?.name;
  const address = order.shipping_address;
  const place = address?.city ? `${address.city}/${address.state}` : null;

  const parts = [
    head,
    "",
    ...lines,
    "",
    `💰 <b>${formatCurrency(order.total)}</b>` +
      (order.shipping > 0 ? ` (frete ${formatCurrency(order.shipping)})` : "") +
      (order.coupon_code ? ` · cupom ${escape(order.coupon_code)}` : ""),
    customer ? `👤 ${escape(customer)}${place ? ` — ${escape(place)}` : ""}` : null,
    METHOD_LABEL[method] ? `💳 ${METHOD_LABEL[method]}` : null,
    "",
    `${SITE_URL}/admin/pedidos/${orderId}`,
  ];
  return { text: parts.filter((part) => part !== null).join("\n"), photoUrls };
}

/**
 * Tells the owner about an order. Awaited by the caller but never throws,
 * and gives up after a few seconds, so a checkout is never held up by it.
 */
export async function notifyOrder(orderId: string, kind: OrderAlertKind): Promise<void> {
  if (!token() || chatIds().length === 0) return;
  const work = sendOrderAlert(orderId, kind);
  // On Cloudflare the alert (photos take a few seconds) finishes in the
  // background, so the customer is never kept waiting; elsewhere (tests,
  // next dev without the Cloudflare context) it is simply awaited.
  try {
    getCloudflareContext().ctx.waitUntil(work);
    return;
  } catch {
    await work;
  }
}

async function sendOrderAlert(orderId: string, kind: OrderAlertKind): Promise<void> {
  try {
    const alert = await buildOrderMessage(orderId, kind);
    if (!alert) return;
    const photos = (
      await Promise.all(
        alert.photoUrls.map((url) =>
          loadPhoto(url).catch((error) => {
            console.error("[telegram] foto", url, error);
            return null;
          }),
        ),
      )
    ).filter((photo): photo is TelegramPhoto => photo !== null);

    await Promise.all(
      chatIds().map(async (chat_id) => {
        if (photos.length > 0) {
          try {
            await sendTelegramPhotos(chat_id, photos, alert.text);
            return;
          } catch (error) {
            console.error("[telegram] fotos falharam, enviando só o texto", error);
          }
        }
        await sendTelegramMessage(alert.text, [chat_id]);
      }),
    );
  } catch (error) {
    console.error("[telegram]", kind, orderId, error);
  }
}
