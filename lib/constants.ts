import type { OrderStatus } from "@/lib/database.types";

/**
 * The store's one public address. Fixed here (not only in the build's
 * NEXT_PUBLIC_SITE_URL) so links, the sitemap, Google's data and the
 * webhook URLs shown in the panel can never point at an old domain.
 * Locally (next dev) the env var or localhost is used instead.
 */
export const SITE_URL =
  process.env.NODE_ENV === "production"
    ? "https://gcconceptt.com.br"
    : process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

// Internal browser-storage keys: kept as they are so shoppers' bags,
// favourites and cookie choices survive the rename to GC Concept.
export const CART_STORAGE_KEY = "king-store:cart";
/** The coupon applied in the bag — only the code; the discount is always
 * recomputed by the server (/api/coupons/validate). */
export const COUPON_STORAGE_KEY = "king-store:coupon";
export const COOKIE_CONSENT_KEY = "king-store:cookie-consent";
/** The name typed before opening WhatsApp, offered again next time. */
export const CUSTOMER_NAME_STORAGE_KEY = "king-store:customer-name";
/** Fired on `window` the moment cookie consent is accepted, so other
 * already-mounted widgets (e.g. the WhatsApp float, which raises itself
 * to clear the cookie banner) can react in the same tab — a `storage`
 * event only fires in *other* tabs, so it can't do this job. */
export const COOKIE_CONSENT_EVENT = "king-store:cookie-consent-change";
export const COLLECTION_PAGE_SIZE = 12;

/**
 * How many products each home rail holds.
 *
 * Deliberately generous: the rails drag sideways now, so a long one costs
 * nothing but a swipe, while a short one silently hides stock the store
 * just published. A new product comes marked for "Novidades", and that
 * shelf lists its unnumbered products newest first — which keeps
 * "cadastrou, aparece na home" true however long the shelf gets.
 */
export const HOME_RAIL_LIMIT = 24;

/**
 * Where the shopper finishes paying. Both paths build the *same* order —
 * same items, same address, same stock rules — so a sale closed over
 * WhatsApp still lands in Pedidos and still waits on the admin to mark it
 * paid before stock moves. Only the last step differs.
 *
 * This is the shopper's choice, not the store's. The store's side of it is
 * PAYMENT_PROVIDER, which says whether an online checkout exists to offer
 * at all — see getPaymentProvider().
 */
export const CHECKOUT_METHODS = {
  site: {
    label: "Pagar pelo site",
    description: "Cartão, Pix ou boleto pelo Mercado Pago.",
  },
  whatsapp: {
    label: "Finalizar no WhatsApp",
    description: "Você combina o pagamento direto com a loja.",
  },
} as const;

export type CheckoutMethod = keyof typeof CHECKOUT_METHODS;

/** Pre-selects the method on the checkout's payment step. Nothing in the
 * storefront links with it today — the choice is made on that step itself —
 * so it exists for an external link (a campaign, a WhatsApp broadcast) that
 * wants to land the shopper on one option already picked. */
export const CHECKOUT_METHOD_PARAM = "via";

export function isCheckoutMethod(value: unknown): value is CheckoutMethod {
  return value === "site" || value === "whatsapp";
}

/**
 * O nome em português de cada `orders.status`.
 *
 * Uma cópia só: a listagem do painel, a ficha do pedido e a página de
 * confirmação da vitrine mostravam o mesmo mapa escrito três vezes, e
 * cada status novo tinha de ser lembrado nos três lugares.
 */
export const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "Aguardando pagamento",
  paid: "Pago",
  processing: "Em preparação",
  shipped: "Enviado",
  delivered: "Entregue",
  canceled: "Cancelado",
  aguardando_whatsapp: "Aguardando WhatsApp",
  expirado: "Expirado",
};

/**
 * Pedido esperando a loja fechar a venda na conversa. São dois caminhos: o
 * botão "Comprar pelo WhatsApp" (status próprio, com código) e o checkout
 * do site finalizado no WhatsApp, que fica `pending` como um do Mercado
 * Pago — o que o separa é a forma de pagamento. A mesma regra em SQL:
 * awaitingWhatsApp (lib/data/whatsapp-orders.ts).
 */
export function isAwaitingWhatsApp(order: {
  status: string;
  payment_method: string | null;
}): boolean {
  return (
    order.status === "aguardando_whatsapp" ||
    (order.status === "pending" && order.payment_method === "whatsapp")
  );
}

/** O status como o painel mostra. */
export function adminOrderStatusLabel(order: {
  status: string;
  payment_method: string | null;
}): string {
  if (isAwaitingWhatsApp(order)) return ORDER_STATUS_LABEL.aguardando_whatsapp;
  return ORDER_STATUS_LABEL[order.status] ?? order.status;
}

/** Pedidos que viraram venda: pagos e tudo o que vem depois. Conta para o
 *  faturamento do painel, para o recorte "Confirmados" do WhatsApp e para a
 *  vitrine "Mais vendidos" da home. */
export const CONFIRMED_ORDER_STATUSES: OrderStatus[] = [
  "paid",
  "processing",
  "shipped",
  "delivered",
];

/** Quanto tempo um pedido de WhatsApp fica de pé antes de expirar.
 *  A regra mora no banco (create_whatsapp_order / expire_whatsapp_orders);
 *  isto é só o número que a interface mostra ao cliente e ao atendente. */
export const WHATSAPP_ORDER_TTL_HOURS = 48;

/**
 * Os recortes da aba "Pedidos WhatsApp". "pendentes" é o estado em que há
 * trabalho a fazer, por isso é o padrão; os outros três são histórico.
 *
 * Mora aqui, e não em lib/data/whatsapp-orders, porque a barra de filtros
 * é um Client Component e aquele módulo é `server-only`.
 *
 * `satisfies` e não `as const`: dá tipagem contextual às listas (cada
 * `statuses` vira `OrderStatus[]`, então um status inventado quebra o
 * build) sem perder as chaves literais de que WhatsAppOrderFilter vive.
 */
export const WHATSAPP_ORDER_FILTERS = {
  pendentes: { label: "Aguardando", statuses: ["aguardando_whatsapp"] },
  confirmados: { label: "Confirmados", statuses: CONFIRMED_ORDER_STATUSES },
  cancelados: { label: "Cancelados", statuses: ["canceled"] },
  expirados: { label: "Expirados", statuses: ["expirado"] },
  todos: { label: "Todos", statuses: [] },
} satisfies Record<string, { label: string; statuses: OrderStatus[] }>;

export type WhatsAppOrderFilter = keyof typeof WHATSAPP_ORDER_FILTERS;

export function isWhatsAppOrderFilter(value: unknown): value is WhatsAppOrderFilter {
  return typeof value === "string" && value in WHATSAPP_ORDER_FILTERS;
}

export const SIZE_ORDER = ["PP", "P", "M", "G", "GG", "XG", "U"] as const;

export const LOW_STOCK_THRESHOLD = 5;

/** A "produto sem variações" is stored as a single product_variants row
 * with this exact color/size pair — reuses every bit of existing
 * variant/cart/order/stock-decrement plumbing instead of a second,
 * parallel stock system. Storefront/admin display code hides this
 * pair rather than showing it as a real color or size. */
export const SIMPLE_VARIANT_COLOR = "Padrão";
export const SIMPLE_VARIANT_SIZE = "U";

export function isSimpleVariant(color: string, size: string): boolean {
  return color === SIMPLE_VARIANT_COLOR && size === SIMPLE_VARIANT_SIZE;
}

/**
 * A product sold in sizes but in a single colourway (one photo, P–XG)
 * stores every row under the same sentinel colour, so the shopper gets a
 * real size picker with per-size stock while no colour swatch is shown.
 * `isSimpleVariant` above is the narrower case: sentinel colour *and*
 * sentinel size, i.e. nothing for the shopper to pick at all.
 */
export function isColorlessVariant(color: string): boolean {
  return color === SIMPLE_VARIANT_COLOR;
}
