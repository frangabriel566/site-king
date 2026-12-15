import "server-only";
import { and, count, desc, eq, inArray, isNotNull, like, or, sql, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { OrderItem } from "@/lib/data/orders";
import {
  WHATSAPP_ORDER_FILTERS,
  type WhatsAppOrderFilter,
} from "@/lib/constants";
import type { OrderStatus, Tables } from "@/lib/database.types";
import { requireAdminPage } from "@/lib/auth/guards";
import { expireWhatsAppOrders } from "@/lib/orders/whatsapp";

export type WhatsAppOrder = Tables<"orders"> & { order_items: OrderItem[] };

const { orders } = schema;

/** Todo pedido que se fecha na conversa, em qualquer status. O painel
 * divide as duas listas por aqui: ou está em Pedidos WhatsApp, ou está em
 * Pedidos (lib/data/orders.ts). O coalesce é para o NOT não dar NULL. */
export const whatsAppOrder = or(
  isNotNull(orders.code),
  sql`coalesce(${orders.payment_method}, '') = 'whatsapp'`,
)!;

/** isAwaitingWhatsApp (lib/constants.ts), em SQL. */
export const awaitingWhatsApp = or(
  eq(orders.status, "aguardando_whatsapp"),
  and(eq(orders.status, "pending"), eq(orders.payment_method, "whatsapp")),
)!;

/**
 * Tudo que se fecha pelo WhatsApp: a compra direta (tem código) e o
 * checkout do site finalizado na conversa (só o número do pedido).
 *
 * O recorte é o código ou a forma de pagamento, não o status: assim que o admin
 * confirma, o pedido vira um `paid` normal e some de qualquer filtro por
 * status — mas continua sendo o pedido daquele código, e o atendente
 * precisa reencontrá-lo pelo número que o cliente tem no celular.
 */
export async function getWhatsAppOrdersAdmin({
  filter = "pendentes",
  search,
}: {
  filter?: WhatsAppOrderFilter;
  search?: string;
} = {}): Promise<WhatsAppOrder[]> {
  await requireAdminPage();

  // A varredura das 48h roda aqui, ao abrir a aba: não há cron neste
  // projeto, e esta é exatamente a hora em que a lista precisa estar
  // correta. Falhar nela não pode derrubar a página — o pior caso é um
  // pedido vencido ainda aparecendo como pendente, e o botão Confirmar
  // recusa esse pedido de qualquer jeito.
  try {
    await expireWhatsAppOrders();
  } catch (error) {
    console.error("[getWhatsAppOrdersAdmin] varredura de expiração falhou", error);
  }

  const conditions: SQL[] = [whatsAppOrder];
  const term = search?.trim().replace(/^#/, "") ?? "";

  if (term) {
    // Buscar por código ignora o filtro de status de propósito. O
    // atendente digita o código que o cliente mandou no WhatsApp para
    // achar *aquele* pedido — devolver "nenhum resultado" só porque ele
    // já foi confirmado, e a aba estava em "Aguardando", seria esconder
    // exatamente a resposta que foi pedida. LIKE (que no SQLite ignora
    // maiúsculas em ASCII) porque "#KS0007" costuma vir colado com o "#",
    // e "ks7" digitado com pressa ainda encontra.
    // O do checkout não tem código: acha-se pelo número ou pelo cliente.
    conditions.push(
      or(
        like(orders.code, `%${term}%`),
        like(
          sql`lower(json_extract(${orders.customer_snapshot}, '$.name'))`,
          `%${term.toLowerCase()}%`,
        ),
        /^\d+$/.test(term) ? eq(orders.order_number, Number(term)) : undefined,
      )!,
    );
  } else if (filter === "pendentes") {
    conditions.push(awaitingWhatsApp);
  } else {
    const statuses = WHATSAPP_ORDER_FILTERS[filter].statuses as readonly OrderStatus[];
    if (statuses.length > 0) conditions.push(inArray(orders.status, [...statuses]));
  }

  return getDb().query.orders.findMany({
    where: and(...conditions),
    orderBy: desc(orders.created_at),
    limit: 200,
    with: { order_items: true },
  });
}

/** Para o selo de contagem na barra da aba. */
export async function countPendingWhatsAppOrders(): Promise<number> {
  await requireAdminPage();
  const [{ value }] = await getDb()
    .select({ value: count() })
    .from(orders)
    .where(awaitingWhatsApp);
  return value;
}
