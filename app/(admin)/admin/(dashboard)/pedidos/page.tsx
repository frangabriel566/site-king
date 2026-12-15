import type { Metadata } from "next";
import Link from "next/link";
import { getAllOrdersAdmin, getOrderItemPhotos } from "@/lib/data/orders";
import { getSiteSettings } from "@/lib/data/settings";
import { OrderCard } from "@/components/admin/order-card";
import { OrdersFilterBar } from "./orders-filter-bar";

export const metadata: Metadata = { title: "Pedidos do site — Painel" };

/** Só os pedidos pagos (ou a pagar) pelo site. Os fechados na conversa
 * ficam em Pedidos WhatsApp — as duas listas não se misturam. */
export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; busca?: string }>;
}) {
  const { status, busca } = await searchParams;
  const [orders, settings] = await Promise.all([
    getAllOrdersAdmin({ status, search: busca }),
    getSiteSettings(),
  ]);
  const photos = await getOrderItemPhotos(orders.flatMap((order) => order.order_items));

  return (
    <div>
      <div className="mb-8">
        <p className="text-label mb-2">Painel</p>
        <h1 className="text-heading text-3xl">Pedidos do site</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Compras com pagamento pelo site. As fechadas na conversa ficam em{" "}
          <Link href="/admin/pedidos-whatsapp" className="text-accent-light hover:underline">
            Pedidos WhatsApp
          </Link>
          .
        </p>
      </div>

      <OrdersFilterBar status={status} search={busca} />

      {orders.length === 0 ? (
        <p className="mt-6 text-sm text-ink-muted">Nenhum pedido do site encontrado.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              photos={photos}
              storeName={settings.store_name}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
