"use server";

import { requireAdmin } from "@/lib/auth/guards";
import {
  findTelegramChats,
  sendTelegramMessage,
  telegramConfigured,
} from "@/lib/notify/telegram";

export type TelegramSetupResult =
  | { ok: true; chats: { id: string; name: string }[]; message: string }
  | { ok: false; message: string };

/** Painel → Integrações → Telegram: lists who wrote to the bot, so the
 * owner can copy their chat id into TELEGRAM_CHAT_ID. */
export async function findTelegramChatsAction(): Promise<TelegramSetupResult> {
  await requireAdmin();
  if (!telegramConfigured().token) {
    return { ok: false, message: "Falta o TELEGRAM_BOT_TOKEN na Cloudflare." };
  }
  try {
    const chats = await findTelegramChats();
    return chats.length > 0
      ? { ok: true, chats, message: "Copie o número do seu chat." }
      : {
          ok: false,
          message: "Nenhuma mensagem encontrada. Mande um \"oi\" para o seu robô no Telegram e toque de novo.",
        };
  } catch (error) {
    console.error("[telegram setup]", error);
    return { ok: false, message: "O Telegram recusou o token. Confira o TELEGRAM_BOT_TOKEN." };
  }
}

export async function sendTelegramTestAction(): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const config = telegramConfigured();
  if (!config.token || !config.chat) {
    return { ok: false, message: "Configure TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID na Cloudflare." };
  }
  try {
    await sendTelegramMessage("🔔 <b>Teste da GC Concept</b>\nOs avisos de venda vão chegar aqui.");
    return { ok: true, message: "Mensagem de teste enviada. Confira o Telegram." };
  } catch (error) {
    console.error("[telegram test]", error);
    return { ok: false, message: "Não foi possível enviar. Confira o token e o chat." };
  }
}
