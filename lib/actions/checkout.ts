"use server";

import { headers } from "next/headers";
import {
  getCartVariants,
  reviseCartItems,
  type CartVariantOption,
  type ReviseCartResult,
} from "@/lib/data/checkout";
import { getBundles } from "@/lib/data/bundles";
import type { BundleMap } from "@/lib/products/bundle";
import { getDb, schema } from "@/lib/db";
import { insertChunks, runBatch } from "@/lib/db/batch";
import { nextOrderNumber } from "@/lib/db/sequences";
import { addressSchema } from "@/lib/validations/address";
import { checkoutContactSchema } from "@/lib/validations/checkout";
import { isValidCpf, onlyDigits } from "@/lib/validations/cpf";
import {
  getPaymentProvider,
  resolvePaymentMethod,
  type PaymentInitResult,
} from "@/lib/payments";
import { getSiteSettings } from "@/lib/data/settings";
import { priceOrder } from "@/lib/orders/pricing";
import { quoteFreight } from "@/lib/shipping/quote";
import { evaluateCoupon } from "@/lib/data/coupons";
import { FIRST_PURCHASE_CODE, isFirstPurchaseCode } from "@/lib/coupons/first-purchase";
import type { CouponOffer } from "@/lib/coupons/rules";
import { isRateLimited, rateLimitKey, recordFailure } from "@/lib/rate-limit";
import type { ShippingQuote } from "@/lib/shipping/melhor-envio";
import { getSalesMode } from "@/lib/sales-mode";
import { notifyOrder } from "@/lib/notify/telegram";
import { isCheckoutMethod, type CheckoutMethod } from "@/lib/constants";

export async function reviseCartAction(
  items: { variantId: string; qty: number }[],
): Promise<ReviseCartResult> {
  return reviseCartItems(items);
}

/** O que a sacola usa para travar o botão "+" no que existe de verdade. */
export async function getCartVariantsAction(
  productIds: string[],
): Promise<Record<string, CartVariantOption[]>> {
  return getCartVariants(productIds);
}

/** "Leve N por X" of the products in the bag, as they are today. */
export async function getCartBundlesAction(productIds: string[]): Promise<BundleMap> {
  return getBundles(productIds);
}

export type CheckoutFreightResult =
  | { ok: true; quotes: ShippingQuote[] }
  | { ok: false; message: string };

/**
 * The checkout's Frete step: Melhor Envio options for the bag as the
 * database has it (prices and stock re-read) and the address's CEP. The
 * prices here are the carrier's; the free-shipping rule is applied on top
 * (freightCharge), the same way the server charges the order.
 */
export async function quoteCheckoutFreightAction(
  cep: string,
  items: { variantId: string; qty: number }[],
): Promise<CheckoutFreightResult> {
  const sales = await getSalesMode(await getSiteSettings());
  if (!sales.checkoutOpen) return { ok: false, message: "Frete indisponível no momento." };
  const revision = await reviseCartItems(items.slice(0, 50));
  if (revision.items.length === 0) {
    return { ok: false, message: "Sua sacola está vazia ou os itens não estão mais disponíveis." };
  }
  const result = await quoteFreight(
    cep,
    revision.items.map((item) => ({ productId: item.productId, quantity: item.availableQty })),
  );
  return result.ok ? { ok: true, quotes: result.quotes } : { ok: false, message: result.error };
}

export type FirstPurchaseDiscount = {
  code: string;
  discount: number;
  freeShipping: boolean;
  offer: CouponOffer;
};

/** Questions per client per minute: enough for someone fixing a digit, too
 * few to find out who is a customer by trying CPFs. */
const FIRST_PURCHASE_CHECKS_PER_MINUTE = 12;

/**
 * "Primeira compra" for the summary, once the Dados step is done: what it
 * takes off this bag for this CPF and phone, or null. A preview, like the
 * coupon: createOrderAction decides again.
 */
export async function getFirstPurchaseDiscountAction(
  buyer: { document: string; phone: string },
  items: { variantId: string; qty: number }[],
): Promise<FirstPurchaseDiscount | null> {
  const document = onlyDigits(String(buyer.document ?? ""));
  const phone = onlyDigits(String(buyer.phone ?? ""));
  if (!isValidCpf(document) || phone.length < 10 || phone.length > 11) return null;
  const key = await rateLimitKey(
    new Request("https://checkout.local", { headers: await headers() }),
    "first-purchase",
  );
  if (await isRateLimited(key, FIRST_PURCHASE_CHECKS_PER_MINUTE)) return null;
  await recordFailure(key);

  const { subtotal } = await reviseCartItems(items.slice(0, 50));
  const check = await evaluateCoupon(FIRST_PURCHASE_CODE, subtotal, { document, phone });
  return check.ok
    ? {
        code: check.code,
        discount: check.discount,
        freeShipping: check.freeShipping,
        offer: check.offer,
      }
    : null;
}

export type CreateOrderInput = {
  address: {
    cep: string;
    street: string;
    number: string;
    complement: string;
    district: string;
    city: string;
    state: string;
  };
  /** Where the shopper chose to finish paying. Omitted means "whatever the
   * store is configured for", which is how this behaved before the choice
   * existed. */
  method?: CheckoutMethod;
  /** CPF do destinatário: o Melhor Envio não gera etiqueta sem ele. */
  document?: string;
  /** Who is buying, typed in the Dados step — the only contact details the
   * order keeps. Required; optional here because it comes from a browser. */
  contact?: { name: string; email: string; phone: string };
  /** The coupon the shopper applied. Without one, "Primeira compra" is
   * looked up here. */
  couponCode?: string;
  /** The summary showed the "Primeira compra" discount: if it doesn't
   * apply anymore the order fails instead of costing more than shown. */
  firstPurchaseShown?: boolean;
  /** The Melhor Envio option picked in the Frete step and the price the
   * shopper saw for it. The server quotes again and charges its own
   * number; a different one fails the order with `freightChanged`. */
  freight?: { serviceId: number; expectedPrice: number };
  items: { variantId: string; qty: number }[];
};

export type CreateOrderResult =
  | { ok: true; orderId: string; orderNumber: number; payment: PaymentInitResult | null }
  | {
      ok: false;
      message: string;
      /** The coupon no longer applies (expired, out of uses, under its
       * minimum…): the checkout drops it so the shopper can retry. */
      couponRejected?: boolean;
      /** The same for the "Primeira compra" discount. */
      firstPurchaseRejected?: boolean;
      /** The freight option is gone or repriced: the checkout quotes again
       * and the shopper picks again. */
      freightChanged?: boolean;
      /** The name, e-mail or phone didn't pass: the checkout sends
       * the shopper back to the Dados step, keeping everything else. */
      contactInvalid?: boolean;
      /** The address didn't pass: back to the Entrega step. */
      addressInvalid?: boolean;
    };

export async function createOrderAction(
  input: CreateOrderInput,
): Promise<CreateOrderResult> {
  // The page redirects while the checkout is closed (lib/sales-mode.ts);
  // this is the same rule for a call that skips the page.
  const sales = await getSalesMode(await getSiteSettings());
  if (!sales.checkoutOpen) {
    return { ok: false, message: "Finalize a compra pela sacola: o pedido segue pelo WhatsApp." };
  }

  // Sem conta de cliente (dez/2026): todo pedido vale pelos dados digitados
  // no passo Dados, guardados em customer_snapshot como num pedido do
  // WhatsApp. Phone keyboards often leave a space after the e-mail.
  const typed = input.contact;
  const contact = checkoutContactSchema.safeParse(
    typed ? { ...typed, email: String(typed.email ?? "").trim() } : {},
  );
  if (!contact.success) {
    return {
      ok: false,
      contactInvalid: true,
      message: contact.error.issues[0]?.message ?? "Confira seus dados.",
    };
  }
  const buyer = {
    name: contact.data.name,
    email: contact.data.email.toLowerCase(),
    phone: onlyDigits(contact.data.phone),
  };

  // Sem CPF a etiqueta do Melhor Envio é recusada, e o pedido já pago
  // ficaria parado no painel.
  const document = onlyDigits(input.document ?? "");
  if (!isValidCpf(document)) {
    return { ok: false, message: "Informe um CPF válido para a entrega." };
  }

  const addressParsed = addressSchema.safeParse({
    ...input.address,
    is_default: false,
  });
  if (!addressParsed.success) {
    return {
      ok: false,
      addressInvalid: true,
      message: addressParsed.error.issues[0]?.message ?? "Confira o endereço de entrega.",
    };
  }

  // Prices and stock are re-read from the database; the cart is never
  // trusted for money.
  const revision = await reviseCartItems(input.items);
  if (revision.items.length === 0) {
    return {
      ok: false,
      message: "Sua sacola está vazia ou os itens não estão mais disponíveis.",
    };
  }

  const subtotal = revision.subtotal;

  // The freight is quoted again here, for the order's own lines and the
  // address being saved — what the Frete step showed was a preview, like
  // the coupon. No option, no order: the checkout always charges freight.
  if (!input.freight) {
    return { ok: false, freightChanged: true, message: "Escolha uma opção de frete." };
  }
  const quote = await quoteFreight(
    addressParsed.data.cep,
    revision.items.map((item) => ({ productId: item.productId, quantity: item.availableQty })),
  );
  if (!quote.ok) {
    return { ok: false, freightChanged: true, message: quote.error };
  }
  const chosenQuote = quote.quotes.find((option) => option.serviceId === input.freight?.serviceId);

  // No coupon of their own: the first purchase's comes by itself.
  const who = { document, phone: buyer.phone };
  let couponToUse: string | undefined = input.couponCode?.trim() || undefined;
  if (!couponToUse) {
    const first = await evaluateCoupon(FIRST_PURCHASE_CODE, subtotal, who);
    if (first.ok) {
      // Shown or not, a discount is welcome; a free shipping the summary
      // didn't show would only fail the freight's price check below.
      if (input.firstPurchaseShown || !first.freeShipping) couponToUse = first.code;
    } else if (input.firstPurchaseShown) {
      return { ok: false, firstPurchaseRejected: true, message: first.message };
    }
  }

  // The same pricing as the WhatsApp order (lib/orders/pricing.ts). The
  // coupon is re-checked against the database subtotal — what the bag
  // showed was only a preview. A coupon that stopped applying in between
  // is an error, not a silent discount of zero: the shopper would
  // otherwise pay more than the total they confirmed. The same goes for a
  // freight that changed price.
  const priced = await priceOrder(subtotal, couponToUse, {
    options: quote.quotes,
    serviceId: input.freight.serviceId,
    expectedPrice: input.freight.expectedPrice,
  }, who);
  if (!priced.ok) {
    return priced.reason === "freight"
      ? { ok: false, freightChanged: true, message: priced.message }
      : isFirstPurchaseCode(couponToUse)
        ? { ok: false, firstPurchaseRejected: true, message: priced.message }
        : { ok: false, couponRejected: true, message: `Cupom removido: ${priced.message}` };
  }
  const { discount, couponCode, shippingMode, shipping, total } = priced.pricing;

  // Resolved before the insert so the row records the route the order
  // actually took, not the route that was asked for — the two differ when
  // the store has no online checkout configured.
  const paymentMethod = resolvePaymentMethod(
    isCheckoutMethod(input.method) ? input.method : undefined,
    sales.mercadoPagoActive,
  );

  // Online payment takes the whole bill at once, and a freight still to be
  // agreed isn't in it. The checkout always quotes now, so this is only the
  // backstop for a pricing that ever came back "a combinar".
  if (paymentMethod === "mercadopago" && shippingMode === "to_agree") {
    return {
      ok: false,
      message: "O frete desta compra é combinado pelo WhatsApp. Escolha finalizar no WhatsApp.",
    };
  }

  const db = getDb();
  const { orders, order_items } = schema;

  const orderId = crypto.randomUUID();
  let orderNumber: number;
  try {
    // Order and items land together or not at all.
    const results = await runBatch(db, [
      db
        .insert(orders)
        .values({
          id: orderId,
          order_number: nextOrderNumber,
          customer_id: null,
          status: "pending",
          subtotal,
          shipping,
          shipping_mode: shippingMode,
          discount,
          total,
          coupon_code: couponCode,
          payment_method: paymentMethod,
          // The address as typed, plus the freight picked: the order pages
          // and the WhatsApp message say which service and how long.
          shipping_address: {
            ...addressParsed.data,
            freight: chosenQuote
              ? {
                  service_id: chosenQuote.serviceId,
                  name: chosenQuote.name,
                  company: chosenQuote.company,
                  days: chosenQuote.deliveryDays,
                }
              : null,
          },
          // What the label is bought with; the panel suggests it first.
          shipping_service: chosenQuote ? String(chosenQuote.serviceId) : null,
          customer_snapshot: {
            name: buyer.name,
            email: buyer.email,
            phone: buyer.phone,
            document,
          },
        })
        .returning({ order_number: orders.order_number }),
      ...insertChunks(
        db,
        order_items,
        revision.items.flatMap((item) =>
          item.parts.map((part) => ({
            order_id: orderId,
            product_id: item.productId,
            variant_id: item.variantId,
            name: item.name,
            color: item.color,
            size: item.size,
            unit_price: part.unitPrice,
            qty: part.qty,
          })),
        ),
      ),
      // No coupon use yet: it counts when the order is paid
      // (lib/coupons/usage.ts), so an abandoned payment spends nothing.
    ]);
    const created = results[0] as { order_number: number }[];
    orderNumber = created[0].order_number;
  } catch (error) {
    console.error("[createOrderAction]", error);
    return { ok: false, message: "Não foi possível criar o pedido." };
  }

  // Fechado na conversa: o dono é avisado já, como na compra direta pelo
  // WhatsApp. O do Mercado Pago só avisa quando o pagamento entra
  // (lib/payments/reconcile.ts). Nunca falha a venda.
  if (paymentMethod === "whatsapp") await notifyOrder(orderId, "created");

  try {
    const provider = getPaymentProvider(
      isCheckoutMethod(input.method) ? input.method : undefined,
      sales.mercadoPagoActive,
    );
    const payment = await provider.createPayment({
      orderId,
      orderNumber,
      subtotal,
      shipping,
      shippingMode,
      discount,
      couponCode,
      total,
      customerName: buyer.name,
      customerEmail: buyer.email,
      items: revision.items.flatMap((item) =>
        item.parts.map((part) => ({
          name: item.name,
          color: item.color,
          size: item.size,
          qty: part.qty,
          unitPrice: part.unitPrice,
        })),
      ),
    });

    return { ok: true, orderId, orderNumber, payment };
  } catch {
    // The order already exists — the shopper can still reach it and pay
    // later (e.g. by re-visiting /pedido/[id]) even if the payment
    // provider call itself failed.
    return { ok: true, orderId, orderNumber, payment: null };
  }
}
