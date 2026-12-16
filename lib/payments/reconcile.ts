import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { fulfillOrderStock } from "@/lib/orders/stock";
import { runBatch } from "@/lib/db/batch";
import { countCouponUse, isCouponLimitError } from "@/lib/coupons/usage";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { notifyOrder } from "@/lib/notify/telegram";

export type MercadoPagoPayment = {
  id: number;
  status: string;
  external_reference: string | null;
  payer?: { email?: string };
};

export type ReconcileOutcome =
  | "no_order"
  | "already_paid"
  | "payment_id_recorded"
  | "paid";

const PAID_STATUSES = ["paid", "processing", "shipped", "delivered"] as const;

/**
 * Applies a Mercado Pago payment (already fetched from their API, never
 * taken from the webhook body) to the order it references.
 *
 * Idempotent: a payment for an order that is already paid is a no-op, and
 * the stock decrement has its own guard (lib/orders/stock.ts), so Mercado
 * Pago resending the same notification changes nothing.
 */
export async function reconcileMercadoPagoPayment(
  payment: MercadoPagoPayment,
): Promise<ReconcileOutcome> {
  const orderId = payment.external_reference;
  if (!orderId) return "no_order";

  const db = getDb();
  const { orders } = schema;
  const order = await db.query.orders.findFirst({
    columns: { id: true, status: true, order_number: true, total: true, customer_snapshot: true },
    where: eq(orders.id, orderId),
  });
  if (!order) return "no_order";

  if ((PAID_STATUSES as readonly string[]).includes(order.status)) return "already_paid";

  if (payment.status !== "approved") {
    await db
      .update(orders)
      .set({ payment_id: String(payment.id) })
      .where(and(eq(orders.id, orderId), notInArray(orders.status, [...PAID_STATUSES])));
    return "payment_id_recorded";
  }

  // O aviso do Mercado Pago e a volta do cliente para /pedido/[id] chegam
  // quase juntos, e os dois leem o pedido ainda pendente. Só quem faz a
  // troca segue adiante; o outro sairia mandando aviso e e-mail repetidos.
  const claimed = await db
    .update(orders)
    .set({ status: "paid", payment_id: String(payment.id) })
    .where(and(eq(orders.id, orderId), notInArray(orders.status, [...PAID_STATUSES])))
    .returning({ id: orders.id });
  if (claimed.length === 0) return "already_paid";

  // The coupon use counts with the payment (lib/coupons/usage.ts). The
  // money is already in, so a coupon that hit its limit meanwhile is only
  // logged — refusing the paid order would be worse.
  try {
    await runBatch(db, [...countCouponUse(db, orderId)]);
  } catch (error) {
    if (!isCouponLimitError(error)) throw error;
    console.error("[mercadopago] cupom acima do limite no pedido", orderId);
  }

  try {
    await fulfillOrderStock(orderId);
  } catch (error) {
    console.error("[mercadopago] baixa de estoque falhou", error);
  }

  // Aviso no Telegram: venda paga pelo site. Pedido no site ainda não pago
  // não avisa; pedido pelo WhatsApp avisa em lib/actions/whatsapp-orders.ts.
  await notifyOrder(orderId, "paid");

  const snapshot = order.customer_snapshot;
  const email = snapshot?.email ?? payment.payer?.email;
  if (email) {
    const items = await db
      .select({
        name: schema.order_items.name,
        color: schema.order_items.color,
        size: schema.order_items.size,
        qty: schema.order_items.qty,
        unit_price: schema.order_items.unit_price,
      })
      .from(schema.order_items)
      .where(eq(schema.order_items.order_id, orderId));

    await sendOrderConfirmationEmail({
      to: email,
      customerName: snapshot?.name ?? "cliente",
      orderNumber: order.order_number,
      total: order.total,
      items: items.map((i) => ({
        name: i.name,
        color: i.color ?? "",
        size: i.size ?? "",
        qty: i.qty,
        unitPrice: i.unit_price,
      })),
    });
  }

  return "paid";
}
