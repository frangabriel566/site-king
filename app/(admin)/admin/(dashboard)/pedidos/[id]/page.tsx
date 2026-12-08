import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getOrderByIdAdmin, getOrderItemPhotos } from "@/lib/data/orders";
import { OrderItemThumb } from "@/components/admin/order-item-thumb";
import { getSiteSettings } from "@/lib/data/settings";
import { formatCurrency, formatDateTime, formatVariantLabel } from "@/lib/format";
import { orderSummaryLines, summaryFromOrder } from "@/lib/orders/summary";
import { getSalesMode } from "@/lib/sales-mode";
import { OrderStatusForm } from "./order-status-form";
import { ShippingLabel } from "./shipping-label";
import { SyncPaymentButton } from "./sync-payment-button";
import { formatCpf } from "@/lib/validations/cpf";
import { RecoveryWhatsAppButton } from "@/components/admin/recovery-whatsapp-button";
import { isRecoverableOrder } from "@/lib/orders/recovery-message";
import { isLocalDelivery } from "@/lib/shipping/free-ceps";

export const metadata: Metadata = { title: "Pedido — Painel" };

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [order, settings] = await Promise.all([getOrderByIdAdmin(id), getSiteSettings()]);
  if (!order) notFound();
  const photos = await getOrderItemPhotos(order.order_items);
  // Without Melhor Envio every quote and label fails; a label already
  // bought is still shown.
  // Local delivery (free CEP) is taken by the store itself: no label.
  const showLabel =
    Boolean(order.melhorenvio_order_id) ||
    ((await getSalesMode(settings)).melhorEnvioActive && !isLocalDelivery(order.shipping_service));

  const snapshot = order.customer_snapshot as {
    name?: string;
    email?: string;
    phone?: string;
    document?: string;
  } | null;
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
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-label mb-2">Pedidos</p>
          <h1 className="text-heading text-3xl">Pedido #{order.code ?? order.order_number}</h1>
          <p className="mt-2 text-sm text-ink-muted">{formatDateTime(order.created_at)}</p>
        </div>
        <Link
          href={`/admin/imprimir/pedido/${order.id}`}
          target="_blank"
          className="rounded-md border border-line px-4 py-2 text-sm hover:border-accent-light hover:text-accent-light print:hidden"
        >
          Imprimir pedido
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-8">
          <div>
            <p className="text-label mb-3">Itens</p>
            <div className="rounded-lg border border-line bg-card">
              <table className="w-full text-sm">
                <tbody>
                  {order.order_items.map((item) => (
                    <tr key={item.id} className="border-b border-line last:border-0">
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <OrderItemThumb url={photos.get(item.id)} alt={item.name} />
                          <div>
                            {item.name}
                            <span className="block text-xs text-ink-muted">
                              {[formatVariantLabel(item.color, item.size), `Qtd. ${item.qty}`]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        {formatCurrency(item.unit_price * item.qty)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* The same lines the shopper saw (lib/orders/summary.ts):
                "Frete: a combinar" means it is quoted in the conversation. */}
            <div className="mt-4 flex flex-col gap-1 text-sm">
              {orderSummaryLines(summaryFromOrder(order)).map((line) => (
                <div
                  key={line.kind}
                  className={
                    line.kind === "total"
                      ? "mt-1 flex justify-between border-t border-line pt-1 font-medium"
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
          </div>

          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
            <div>
              <p className="text-label mb-3">Cliente</p>
              <p className="text-sm">{snapshot?.name ?? "—"}</p>
              <p className="text-sm text-ink-muted">{snapshot?.email ?? "—"}</p>
              <p className="text-sm text-ink-muted">{snapshot?.phone ?? "—"}</p>
              {snapshot?.document && (
                <p className="text-sm text-ink-muted">CPF {formatCpf(snapshot.document)}</p>
              )}
            </div>
            {address && (
              <div>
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
          </div>

          <div>
            <p className="text-label mb-3">Pagamento</p>
            <p className="text-sm text-ink-muted">
              {order.payment_method ?? "—"}
              {order.payment_id ? ` · ID ${order.payment_id}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          {isRecoverableOrder(order.status) && (
            <div className="rounded-lg border border-line bg-card p-5 print:hidden">
              <p className="text-label mb-2">Compra não finalizada</p>
              <p className="mb-4 text-sm text-ink-muted">
                Chame o cliente com uma mensagem pronta perguntando o que o fez
                parar (frete, pagamento, tamanho, preço) e tente fechar a venda.
              </p>
              <RecoveryWhatsAppButton
                variant="block"
                status={order.status}
                phone={snapshot?.phone}
                customerName={snapshot?.name}
                storeName={settings.store_name}
                orderCode={String(order.code ?? order.order_number)}
                items={order.order_items}
                total={formatCurrency(order.total)}
              />
            </div>
          )}
          {order.status === "aguardando_whatsapp" ? (
            // O formulário genérico levaria este pedido a "Pago" por
            // fulfill_order_stock(), que ignora em silêncio uma variação
            // sem saldo. Enquanto a venda não está fechada, a única porta
            // é a aba de WhatsApp, onde a baixa é transacional e recusa o
            // pedido inteiro se faltar uma peça.
            <div className="rounded-lg border border-line bg-card p-5 print:hidden">
              <p className="text-label mb-2">Aguardando WhatsApp</p>
              <p className="text-sm text-ink-muted">
                Código <strong className="text-fg">#{order.code}</strong>. Confirme
                ou cancele esta venda em{" "}
                <Link
                  href="/admin/pedidos-whatsapp"
                  className="text-accent-light hover:underline"
                >
                  Pedidos WhatsApp
                </Link>
                {order.expires_at
                  ? ` — ela expira em ${formatDateTime(order.expires_at)}.`
                  : "."}
              </p>
            </div>
          ) : (
            <>
            {order.status === "pending" && order.payment_method === "mercadopago" && (
              <div className="print:hidden">
                <SyncPaymentButton orderId={order.id} />
              </div>
            )}
            <OrderStatusForm
              // O status pode mudar por fora do formulário (botão de
              // verificar pagamento); a key recria o Select com o valor novo
              // em vez de ficar com o antigo e reverter ao salvar.
              key={`${order.status}|${order.tracking_code ?? ""}`}
              orderId={order.id}
              currentStatus={order.status}
              currentTrackingCode={order.tracking_code}
            />
            </>
          )}
          {showLabel && (
            <ShippingLabel
              orderId={order.id}
              initialDocument={snapshot?.document ?? ""}
              preferredServiceId={order.shipping_service ? Number(order.shipping_service) || null : null}
              initial={
                order.melhorenvio_order_id
                  ? {
                      melhorenvioOrderId: order.melhorenvio_order_id,
                      labelUrl: order.label_url,
                      trackingCode: order.tracking_code,
                    }
                  : null
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
