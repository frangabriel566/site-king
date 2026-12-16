import type { Metadata } from "next";
import { getWhatsAppOrdersAdmin } from "@/lib/data/whatsapp-orders";
import { isFirstPurchaseCode } from "@/lib/coupons/first-purchase";
import { getOnePerPhoneCodes } from "@/lib/data/coupons";
import {
  isWhatsAppOrderFilter,
  WHATSAPP_ORDER_FILTERS,
  WHATSAPP_ORDER_TTL_HOURS,
} from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { shippingText } from "@/lib/orders/summary";
import { getOrderItemPhotos } from "@/lib/data/orders";
import { getSiteSettings } from "@/lib/data/settings";
import { OrderCard } from "@/components/admin/order-card";
import { WhatsAppFilterBar } from "./whatsapp-filter-bar";
import { WhatsAppOrderActions } from "./whatsapp-order-actions";

export const metadata: Metadata = { title: "Pedidos WhatsApp — Painel" };

/** A aba lê o estado agora (inclusive a varredura das 48h), então não
 *  pode servir HTML de cache. */
export const dynamic = "force-dynamic";

/** "Expira em 31h" é o que decide se vale a pena cobrar o cliente ou
 *  deixar morrer — mais útil que a data crua, que exige o atendente
 *  fazer a conta de cabeça. */
function remainingLabel(expiresAt: string): string {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Expirando";
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 1) return `Expira em ${hours}h`;
  return `Expira em ${Math.max(1, Math.round(ms / 60_000))} min`;
}

export default async function AdminWhatsAppOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string; busca?: string }>;
}) {
  const { filtro, busca } = await searchParams;
  const filter = isWhatsAppOrderFilter(filtro) ? filtro : "pendentes";
  const orders = await getWhatsAppOrdersAdmin({ filter, search: busca });
  const onePerPhone = await getOnePerPhoneCodes(
    orders.flatMap((order) => (order.coupon_code ? [order.coupon_code] : [])),
  );
  const [photos, settings] = await Promise.all([
    getOrderItemPhotos(orders.flatMap((order) => order.order_items)),
    getSiteSettings(),
  ]);
  const searching = Boolean(busca?.trim());

  return (
    <div>
      <div className="mb-8">
        <p className="text-label mb-2">Painel</p>
        <h1 className="text-heading text-3xl">Pedidos WhatsApp</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Pedidos abertos pelo botão &ldquo;Comprar pelo WhatsApp&rdquo; da loja.
          Eles <strong>não reservam estoque</strong>: a baixa acontece quando
          você confirma a venda, e pendentes expiram sozinhos depois de{" "}
          {WHATSAPP_ORDER_TTL_HOURS} horas. Os que vieram do checkout do site e
          terminaram no WhatsApp também aparecem aqui: abra o pedido para
          marcar como pago ou cancelar.
        </p>
      </div>

      <WhatsAppFilterBar filter={filter} search={busca} />

      {searching && (
        <p className="mt-4 text-xs text-ink-muted">
          Buscando por código, número ou cliente em todos os status, ignorando o filtro
          &ldquo;{WHATSAPP_ORDER_FILTERS[filter].label}&rdquo;.
        </p>
      )}

      {orders.length === 0 ? (
        <p className="mt-6 text-sm text-ink-muted">
          {searching
            ? "Nenhum pedido de WhatsApp com essa busca."
            : "Nenhum pedido de WhatsApp neste filtro."}
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {orders.map((order) => {
            const snapshot = order.customer_snapshot as { phone?: string } | null;
            const isPending = order.status === "aguardando_whatsapp";
            return (
              <OrderCard
                key={order.id}
                order={order}
                photos={photos}
                storeName={settings.store_name}
                note={
                  <>
                    {[
                      order.code ? `Pedido #${order.order_number}` : "Pelo checkout do site",
                      snapshot?.phone,
                      // O total é só dos produtos: o frete é grátis ou se
                      // combina na conversa, e nunca entra nesse número.
                      order.shipping_mode !== "charged" &&
                        `frete ${shippingText(order.shipping_mode)}`,
                      order.coupon_code &&
                        `${isFirstPurchaseCode(order.coupon_code) ? "primeira compra" : `cupom ${order.coupon_code}`}${
                          order.discount > 0 ? ` (-${formatCurrency(order.discount)})` : ""
                        }`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {isPending && order.expires_at && (
                      <span className="mt-0.5 block text-[var(--warning)]">
                        {remainingLabel(order.expires_at)}
                      </span>
                    )}
                  </>
                }
              >
                {isPending && (
                  <WhatsAppOrderActions
                    orderId={order.id}
                    code={order.code ?? ""}
                    total={formatCurrency(order.total)}
                    couponCode={order.coupon_code}
                    discount={order.discount > 0 ? `-${formatCurrency(order.discount)}` : null}
                    onePerPhone={Boolean(order.coupon_code && onePerPhone.has(order.coupon_code))}
                    initialPhone={order.customer_phone ?? snapshot?.phone ?? ""}
                  />
                )}
              </OrderCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}
