import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getOrderForConfirmation } from "@/lib/data/orders";
import { CONFIRMED_ORDER_STATUSES, adminOrderStatusLabel, isAwaitingWhatsApp } from "@/lib/constants";
import { PurchaseTracker } from "@/components/shop/purchase-tracker";
import { analyticsItemFromOrderLine } from "@/lib/analytics/items";
import { formatCurrency, formatDateTime, formatVariantLabel } from "@/lib/format";
import { orderSummaryLines, summaryFromOrder } from "@/lib/orders/summary";
import { syncOrderPayment } from "@/lib/payments/sync";
import { isLocalDelivery } from "@/lib/shipping/free-ceps";

export const metadata: Metadata = { title: "Pedido" };

/** "Pedido confirmado" é só para venda fechada: um pedido sem pagamento, ou
 * cancelado, dizia a mesma coisa. */
const UNCONFIRMED_TITLE: Record<string, string> = {
  pending: "Pedido recebido",
  aguardando_whatsapp: "Pedido gerado",
  canceled: "Pedido cancelado",
  expirado: "Pedido expirado",
};

export default async function OrderConfirmationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let order = await getOrderForConfirmation(id);
  if (!order) notFound();

  // O cliente volta do Mercado Pago para cá. Se o webhook ainda não chegou
  // (ou falhou), confere o pagamento direto na API antes de mostrar a página.
  if (order.status === "pending") {
    const outcome = await syncOrderPayment(order.id);
    if (outcome === "paid") order = (await getOrderForConfirmation(id)) ?? order;
  }

  // GA4 purchase: only for an order confirmed in the database right now
  // (paid via Mercado Pago, or confirmed by the store) — never for one
  // still waiting. Product and order data only, nothing about the person.
  const confirmed = CONFIRMED_ORDER_STATUSES.includes(order.status);
  const purchase = confirmed
    ? {
        transactionId: String(order.order_number),
        value: order.total,
        shipping: order.shipping,
        discount: order.discount,
        coupon: order.coupon_code,
        items: order.order_items.map(analyticsItemFromOrderLine),
      }
    : null;

  const address = order.shipping_address as {
    street?: string;
    number?: string;
    complement?: string;
    district?: string;
    city?: string;
    state?: string;
    cep?: string;
    /** The Melhor Envio option picked at the checkout. */
    freight?: { service_id?: number; name: string; company: string; days: number } | null;
  } | null;

  return (
    <div className="px-8 py-16 md:px-12">
      {purchase && <PurchaseTracker purchase={purchase} />}
      <div className="mx-auto max-w-2xl">
        <p className="text-label mb-3">
          {confirmed ? "Pedido confirmado" : (UNCONFIRMED_TITLE[order.status] ?? "Pedido recebido")}
        </p>
        {/* Um pedido nascido no WhatsApp é conhecido pelo código, não pelo
            número interno: é o código que está na conversa do cliente. */}
        <h1 className="text-2xl font-bold text-fg md:text-3xl">
          #{order.code ?? order.order_number}
        </h1>
        <p className="mt-3 text-sm text-ink-muted">
          {formatDateTime(order.created_at)} · {adminOrderStatusLabel(order)}
        </p>

        {order.status === "pending" && isAwaitingWhatsApp(order) && (
          <p className="mt-6 rounded-md border border-line bg-surface p-4 text-sm text-muted-foreground">
            Mande a mensagem no WhatsApp para combinar o pagamento com a loja.
            Assim que ele for confirmado, o status deste pedido muda aqui.
          </p>
        )}

        {order.status === "pending" && !isAwaitingWhatsApp(order) && (
          <p className="mt-6 rounded-md border border-line bg-surface p-4 text-sm text-muted-foreground">
            Assim que o pagamento for confirmado, você recebe um e-mail e o
            status deste pedido é atualizado automaticamente.
          </p>
        )}

        {order.status === "aguardando_whatsapp" && (
          <p className="mt-6 rounded-md border border-line bg-surface p-4 text-sm text-muted-foreground">
            Este pedido está guardado com a loja até{" "}
            {order.expires_at ? formatDateTime(order.expires_at) : "ser confirmado"}.
            Mande o código no WhatsApp para combinar frete e pagamento — o
            estoque só sai quando a loja confirmar a venda.
          </p>
        )}

        <div className="mt-10 border-y border-line py-6">
          <p className="text-label mb-4">Itens</p>
          <ul className="flex flex-col gap-4">
            {order.order_items.map((item) => (
              <li key={item.id} className="flex items-center justify-between text-sm">
                <div>
                  <p>{item.name}</p>
                  <p className="text-xs text-ink-muted">
                    {[formatVariantLabel(item.color, item.size), `Qtd. ${item.qty}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span>{formatCurrency(item.unit_price * item.qty)}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* The lines the bag and the WhatsApp message showed
            (lib/orders/summary.ts), from what the order recorded. */}
        <div className="mt-6 flex flex-col gap-2 text-sm">
          {orderSummaryLines(summaryFromOrder(order)).map((line) => (
            <div
              key={line.kind}
              className={
                line.kind === "total"
                  ? "mt-2 flex justify-between border-t border-line pt-2 text-base"
                  : "flex justify-between"
              }
            >
              <span className={line.kind === "total" ? undefined : "text-ink-muted"}>
                {line.label}
              </span>
              <span>{line.value}</span>
            </div>
          ))}
        </div>

        {address && (
          <div className="mt-10">
            <p className="text-label mb-3">Endereço de entrega</p>
            <p className="text-sm text-ink-muted">
              {address.street}, {address.number}
              {address.complement ? ` — ${address.complement}` : ""}
              <br />
              {address.district}, {address.city} — {address.state}
              <br />
              {address.cep}
              {address.freight && (
                <>
                  <br />
                  {isLocalDelivery(address.freight.service_id)
                    ? "Envio: entrega local pela loja (frete grátis)"
                    : `Envio: ${[address.freight.company, address.freight.name].filter(Boolean).join(" ")} — até ${address.freight.days} ${address.freight.days === 1 ? "dia útil" : "dias úteis"} após a postagem`}
                </>
              )}
            </p>
          </div>
        )}

        <Link
          href="/colecao"
          className="mt-12 inline-block text-sm font-medium text-gold-text hover:underline"
        >
          Continuar comprando →
        </Link>
      </div>
    </div>
  );
}
