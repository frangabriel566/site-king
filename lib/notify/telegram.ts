import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { formatCurrency } from "@/lib/format";
import { SIMPLE_VARIANT_SIZE, SITE_URL } from "@/lib/constants";

/**
 * Sale alerts on the owner's phone, through a Telegram bot.
 *
 * Configured in Cloudflare (Workers → site-king → Settings → Variables):
 * - TELEGRAM_BOT_TOKEN (Secret): the token @BotFather gives.
 * - TELEGRAM_CHAT_ID (Text): where to send. Found in Painel → Integrações
 *   → Telegram after sending any message to the bot.
 *   Several chats: separate the ids with commas.
 *
 * Never in the way of a sale: without the variables it does nothing, and
 * any failure (Telegram down, wrong token) is only logged.
 */

export type OrderAlertKind = "created" | "paid";

const TIMEOUT_MS = 4000;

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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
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

async function buildOrderMessage(orderId: string, kind: OrderAlertKind): Promise<string | null> {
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
    })
    .from(schema.order_items)
    .where(eq(schema.order_items.order_id, orderId));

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
  return parts.filter((part) => part !== null).join("\n");
}

/**
 * Tells the owner about an order. Awaited by the caller but never throws,
 * and gives up after a few seconds, so a checkout is never held up by it.
 */
export async function notifyOrder(orderId: string, kind: OrderAlertKind): Promise<void> {
  if (!token() || chatIds().length === 0) return;
  try {
    const text = await buildOrderMessage(orderId, kind);
    if (text) await sendTelegramMessage(text);
  } catch (error) {
    console.error("[telegram]", kind, orderId, error);
  }
}
