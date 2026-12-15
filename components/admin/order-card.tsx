import type { ReactNode } from "react";
import Link from "next/link";
import type { OrderWithItems } from "@/lib/data/orders";
import { adminOrderStatusLabel, isAwaitingWhatsApp } from "@/lib/constants";
import { formatCurrency, formatDateTime, formatVariantLabel } from "@/lib/format";
import { StatusBadge, ORDER_STATUS_TONE } from "@/components/admin/status-badge";
import { OrderItemThumb } from "@/components/admin/order-item-thumb";
import { DeleteButton } from "@/components/admin/delete-button";
import { RecoveryWhatsAppButton } from "@/components/admin/recovery-whatsapp-button";
import { deleteOrderAction } from "@/lib/actions/orders";

/**
 * Um pedido nas listas do painel — a mesma ficha em Pedidos (site) e em
 * Pedidos WhatsApp. Já mostra as peças — foto, cor, tamanho e quantidade —
 * para separar a mercadoria direto dali, sem abrir pedido por pedido.
 */
export function OrderCard({
  order,
  photos,
  storeName,
  note,
  children,
}: {
  order: OrderWithItems;
  photos: Map<string, string>;
  storeName: string;
  /** Linha extra embaixo da data (prazo, frete, cupom). */
  note?: ReactNode;
  /** Botões próprios da lista, acima da barra de links. */
  children?: ReactNode;
}) {
  const snapshot = order.customer_snapshot as { name?: string; phone?: string } | null;
  const units = order.order_items.reduce((sum, item) => sum + item.qty, 0);
  const label = String(order.code ?? order.order_number);
  const total = formatCurrency(order.total);

  return (
    <li className="rounded-lg border border-line bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href={`/admin/pedidos/${order.id}`} className="font-medium hover:text-accent-light">
            #{label}
          </Link>
          <StatusBadge tone={ORDER_STATUS_TONE[order.status]}>
            {adminOrderStatusLabel(order)}
          </StatusBadge>
        </div>
        <span className="font-medium">{total}</span>
      </div>

      <div className="px-4 py-3">
        <p className="text-xs text-ink-muted">
          {formatDateTime(order.created_at)} · {snapshot?.name ?? "Visitante"} · {units}{" "}
          {units === 1 ? "peça" : "peças"}
        </p>
        {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
        <ul className="mt-3 flex flex-col gap-3">
          {order.order_items.map((item) => {
            const variant = formatVariantLabel(item.color, item.size);
            return (
              <li key={item.id} className="flex items-center gap-3">
                <OrderItemThumb url={photos.get(item.id)} alt={item.name} size={44} />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate">{item.name}</p>
                  <p className="text-xs text-ink-muted">
                    {[variant, `Qtd. ${item.qty}`].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        {children && <div className="mt-4">{children}</div>}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-2 text-sm">
        <Link href={`/admin/pedidos/${order.id}`} className="text-accent-light hover:underline">
          Abrir
        </Link>
        <Link
          href={`/admin/imprimir/pedido/${order.id}`}
          target="_blank"
          className="text-accent-light hover:underline"
        >
          Imprimir
        </Link>
        <RecoveryWhatsAppButton
          // O do checkout fechado na conversa está `pending`, mas não tem
          // pagamento online que tenha falhado: a mensagem é a do WhatsApp.
          status={isAwaitingWhatsApp(order) ? "aguardando_whatsapp" : order.status}
          phone={snapshot?.phone}
          customerName={snapshot?.name}
          storeName={storeName}
          orderCode={label}
          items={order.order_items}
          total={total}
        />
        <div className="ml-auto">
          <DeleteButton
            itemLabel={`o pedido #${label}`}
            description={
              order.stock_decremented_at
                ? `As peças voltam ao estoque e o pedido de ${total} sai da lista e dos totais de vez. Pagamento no Mercado Pago e etiqueta do Melhor Envio não são cancelados por aqui. Não dá para recuperar.`
                : `O pedido de ${total} sai da lista de vez. Não dá para recuperar.`
            }
            action={deleteOrderAction.bind(null, order.id)}
          />
        </div>
      </div>
    </li>
  );
}
