"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { findTelegramChatsAction, sendTelegramTestAction } from "@/lib/actions/telegram";

/** Painel → Integrações → "Avisos de venda no Telegram". */
export function TelegramCard({ hasToken, hasChat }: { hasToken: boolean; hasChat: boolean }) {
  const [pending, startTransition] = useTransition();
  const [chats, setChats] = useState<{ id: string; name: string }[]>([]);

  const status = hasToken && hasChat ? "Ativo" : hasToken ? "Falta o chat" : "Desligado";

  return (
    <section className="rounded-lg border border-line bg-card p-5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-fg">Avisos de venda no Telegram</h2>
        <span className="text-xs font-semibold uppercase text-ink-muted">{status}</span>
      </div>
      <p className="mb-4 text-sm text-ink-muted">
        Mensagem no seu celular a cada venda paga pelo site (pagamento aprovado) e a cada pedido
        gerado pelo WhatsApp.
      </p>

      <ol className="mb-4 flex list-decimal flex-col gap-1 pl-5 text-sm text-fg">
        <li>
          No Telegram, fale com <strong>@BotFather</strong>, mande <code>/newbot</code> e crie o robô.
        </li>
        <li>
          Na Cloudflare (Workers → site-king → Settings → Variables), crie o <strong>Secret</strong>{" "}
          <code>TELEGRAM_BOT_TOKEN</code> com o token que o BotFather deu.
          {hasToken && " ✓"}
        </li>
        <li>Abra o seu robô no Telegram e mande um &quot;oi&quot;.</li>
        <li>
          Toque em <strong>Buscar meu chat</strong> abaixo, copie o número e crie a variável{" "}
          <strong>Text</strong> <code>TELEGRAM_CHAT_ID</code> com ele.
          {hasChat && " ✓"}
        </li>
        <li>
          Toque em <strong>Enviar teste</strong>.
        </li>
      </ol>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending || !hasToken}
          onClick={() =>
            startTransition(async () => {
              const result = await findTelegramChatsAction();
              if (result.ok) setChats(result.chats);
              (result.ok ? toast.success : toast.error)(result.message);
            })
          }
        >
          Buscar meu chat
        </Button>
        <Button
          type="button"
          disabled={pending || !hasToken || !hasChat}
          onClick={() =>
            startTransition(async () => {
              const result = await sendTelegramTestAction();
              (result.ok ? toast.success : toast.error)(result.message);
            })
          }
        >
          Enviar teste
        </Button>
      </div>

      {chats.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2 text-sm">
          {chats.map((chat) => (
            <li key={chat.id} className="flex items-center justify-between gap-3 rounded border border-line px-3 py-2">
              <span className="text-fg">{chat.name}</span>
              <button
                type="button"
                className="font-mono font-semibold text-fg underline"
                onClick={() => {
                  void navigator.clipboard?.writeText(chat.id);
                  toast.success("Número copiado.");
                }}
              >
                {chat.id}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
