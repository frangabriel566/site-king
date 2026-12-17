"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { unstable_isUnrecognizedActionError as isUnrecognizedActionError, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCart } from "@/lib/cart/context";
import { openWhatsAppTab, trackBeginCheckout } from "@/lib/analytics/events";
import { analyticsItemFromCart } from "@/lib/analytics/items";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCpf, isValidCpf } from "@/lib/validations/cpf";
import { checkoutContactSchema } from "@/lib/validations/checkout";
import { addressSchema } from "@/lib/validations/address";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CouponField } from "@/components/shop/coupon-field";
import { AddressFields, EMPTY_ADDRESS, type AddressFieldsValue } from "@/components/shop/address-fields";
import { OrderSummary } from "@/components/shop/order-summary";
import { EmptyState } from "@/components/shop/empty-state";
import {
  reviseCartAction,
  createOrderAction,
  getFirstPurchaseDiscountAction,
  quoteCheckoutFreightAction,
  type FirstPurchaseDiscount,
} from "@/lib/actions/checkout";
import { formatCurrency, formatPhone } from "@/lib/format";
import type { ShippingQuote } from "@/lib/shipping/melhor-envio";
import { CHECKOUT_METHODS, type CheckoutMethod } from "@/lib/constants";
import { cheapestFreight, freightCharge, shippingModeFor } from "@/lib/orders/summary";
import { couponOfferLabel } from "@/lib/coupons/rules";
import { useShopConfig } from "@/components/shop/shop-config-provider";
import type { RevisedItem } from "@/lib/data/checkout";
import { useBagCoupon } from "@/lib/hooks/use-bag-coupon";
import { useCartStock } from "@/lib/hooks/use-cart-stock";
import { isLocalDelivery } from "@/lib/shipping/free-ceps";

// Três passos, sem conta nenhuma (como na Nuvemshop): o cliente digita os
// dados, o endereço com o frete logo abaixo, e paga.
type Step = 1 | 2 | 3;

const STEP_LABELS: Record<Step, string> = {
  1: "Dados",
  2: "Entrega",
  3: "Pagamento",
};

export function CheckoutWizard({
  onlineAvailable,
  initialMethod,
}: {
  /** False when the store has no online checkout configured — then there
   * is nothing to choose between and the payment step says so instead of
   * offering an option that can't be honoured. */
  onlineAvailable: boolean;
  /** Pre-selected from the product page, which is where the shopper picks
   * between paying here and finishing on WhatsApp. They can still change
   * it below — the order is only created at the end of this wizard. */
  initialMethod: CheckoutMethod;
}) {
  const { items, clear, isHydrated } = useCart();
  const router = useRouter();
  // The free-shipping rule the server applies again in createOrderAction.
  const { freeShippingThreshold } = useShopConfig();

  const [step, setStep] = useState<Step>(1);
  const [contact, setContact] = useState({ name: "", email: "", phone: "" });
  const [address, setAddress] = useState<AddressFieldsValue>(EMPTY_ADDRESS);
  const [cpf, setCpf] = useState("");
  const cpfValid = isValidCpf(cpf);
  const [checkoutMethod, setCheckoutMethod] = useState<CheckoutMethod>(initialMethod);
  // The coupon applied in the bag comes along; it can also be applied or
  // removed here, in the summary.
  const coupon = useBagCoupon();
  // Not for the numbers: it repoints bag lines saved with a variant id that
  // no longer exists (same product, color and size) before the order is
  // priced — see useCartStock.
  useCartStock(items);
  const [revised, setRevised] = useState<RevisedItem[]>([]);
  const [revising, setRevising] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [contactTouched, setContactTouched] = useState(false);
  const contactCheck = checkoutContactSchema.safeParse({ ...contact, email: contact.email.trim() });
  const contactError = contactCheck.success ? null : (contactCheck.error.issues[0]?.message ?? null);
  // "Você tem cupom de desconto?" — asked once the shopper finishes,
  // instead of a field in the summary (pedido do dono da loja).
  const [couponAsk, setCouponAsk] = useState(false);
  // The Frete step: Melhor Envio options for the address's CEP and the bag
  // as the server has it. `quotedFor` is what they were quoted against —
  // a different CEP or bag asks again.
  const [quotes, setQuotes] = useState<ShippingQuote[] | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  /** The tab is older than the last deploy: only a reload gets it going. */
  const [pageOutdated, setPageOutdated] = useState(false);
  const [quotedFor, setQuotedFor] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<number | null>(null);

  // begin_checkout once the bag is known (it lives in localStorage, read
  // after hydration). trackBeginCheckout itself skips the same bag seen
  // again in this tab — a reload, or the way back from the payment page.
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (!isHydrated || items.length === 0 || checkoutTracked.current) return;
    checkoutTracked.current = true;
    trackBeginCheckout(items.map(analyticsItemFromCart), coupon.applied?.code ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, items]);

  useEffect(() => {
    if (!isHydrated) return;
    setRevising(true);
    reviseCartAction(items.map((i) => ({ variantId: i.variantId, qty: i.qty })))
      .then((result) => {
        setRevised(result.items);
        if (result.hasChanges && items.length > 0) {
          toast.warning("Alguns itens da sacola foram ajustados por falta de estoque.");
        }
      })
      .catch((error) => console.error("[CheckoutWizard] reviseCartAction falhou", error))
      .finally(() => setRevising(false));
  }, [isHydrated, items]);

  const subtotal = useMemo(
    () => revised.reduce((sum, i) => sum + i.price * i.availableQty, 0),
    [revised],
  );

  // "Primeira compra": asked once the Dados step is done, and again if the
  // CPF, the phone or the bag changes. A coupon of the shopper's own takes
  // its place. The server decides again when the order is created.
  const [firstPurchase, setFirstPurchase] = useState<FirstPurchaseDiscount | null>(null);
  const buyerKey =
    step > 1 && !revising && !coupon.code
      ? JSON.stringify([
          cpf.replace(/\D/g, ""),
          contact.phone.replace(/\D/g, ""),
          items.map((i) => [i.variantId, i.qty]),
        ])
      : null;
  useEffect(() => {
    if (!buyerKey) return;
    let alive = true;
    const [document, phone, lines] = JSON.parse(buyerKey) as [string, string, [string, number][]];
    getFirstPurchaseDiscountAction(
      { document, phone },
      lines.map(([variantId, qty]) => ({ variantId, qty })),
    )
      .catch(() => null)
      .then((result) => {
        if (alive) setFirstPurchase(result);
      });
    return () => {
      alive = false;
      setFirstPurchase(null);
    };
  }, [buyerKey]);
  const discount = coupon.applied ?? (coupon.code ? null : firstPurchase);
  const showsFirstPurchase = !coupon.applied && discount !== null;

  // The store's rule or a free-shipping coupon decides whether the cheapest
  // option is free; createOrderAction charges the same way
  // (lib/orders/pricing.ts → freightCharge).
  const freeShippingApplies =
    shippingModeFor(subtotal, freeShippingThreshold, Boolean(discount?.freeShipping)) === "free";
  const charge =
    quotes && serviceId !== null ? freightCharge(quotes, serviceId, freeShippingApplies) : null;
  const chosenQuote = quotes?.find((q) => q.serviceId === serviceId) ?? null;
  const shippingMode = charge?.shippingMode ?? "charged";
  const shipping = charge?.shipping ?? 0;
  const canPayOnline = onlineAvailable && charge !== null;

  const cepReady = address.cep.replace(/\D/g, "").length === 8;
  // A mesma regra do servidor: um campo que falte aparece aqui, e não como
  // "endereço inválido" só depois de tocar em Finalizar.
  const addressCheck = addressSchema.safeParse({ ...address, is_default: false });
  const addressError = addressCheck.success
    ? null
    : (addressCheck.error.issues[0]?.message ?? "Confira o endereço.");

  const quoteKey = `${address.cep.replace(/\D/g, "")}|${items
    .map((i) => `${i.variantId}:${i.qty}`)
    .join(",")}`;

  async function loadQuotes() {
    setQuoting(true);
    setQuoteError(null);
    const result = await quoteCheckoutFreightAction(
      address.cep,
      items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
    ).catch((error: unknown) => {
      // Sem rede, ou página aberta desde antes de uma atualização do site:
      // sem isto a tela ficava em "Calculando o frete" para sempre. Na
      // segunda, tentar de novo nunca funciona; só recarregar resolve.
      const outdated = isUnrecognizedActionError(error);
      setPageOutdated(outdated);
      return {
        ok: false as const,
        message: outdated
          ? "O site foi atualizado. Recarregue a página para continuar; sua sacola está salva."
          : "Não foi possível calcular o frete. Confira sua conexão e tente de novo.",
      };
    });
    setQuoting(false);
    setQuotedFor(quoteKey);
    if (!result.ok) {
      setQuotes(null);
      setServiceId(null);
      setQuoteError(result.message);
      return;
    }
    setQuotes(result.quotes);
    // Keeps the pick if it is still offered; else the cheapest.
    setServiceId((current) =>
      current !== null && result.quotes.some((q) => q.serviceId === current)
        ? current
        : (cheapestFreight(result.quotes)?.serviceId ?? null),
    );
  }

  useEffect(() => {
    // O frete aparece logo abaixo do endereço, assim que ele está completo.
    if (step === 2 && cepReady && !revising && quotedFor !== quoteKey && !quoting) {
      void loadQuotes();
    }
    // `quoting` entra na lista: um CEP trocado durante o cálculo é cotado
    // assim que o anterior termina, em vez de travar o botão de pagar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, revising, quoteKey, cepReady, quoting, quotedFor]);

  function requestFinish() {
    // A coupon already applied (in the bag, or just now) needs no question.
    if (discount) void handleFinish();
    else setCouponAsk(true);
  }

  async function handleFinish() {
    if (submitting) return;
    setCouponAsk(false);
    setSubmitting(true);
    const method: CheckoutMethod = canPayOnline ? checkoutMethod : "whatsapp";
    // A aba do WhatsApp abre dentro do toque: depois do `await` o bloqueador
    // de pop-up do celular a recusa, e o cliente ficava com o pedido criado
    // e nenhuma conversa (o mesmo cuidado de WhatsAppBuyButton).
    const tab = method === "whatsapp" ? openWhatsAppTab("checkout") : null;
    let result: Awaited<ReturnType<typeof createOrderAction>>;
    try {
      result = await createOrderAction({
        address,
        document: cpf,
        contact,
        method,
        couponCode: coupon.applied?.code ?? undefined,
        firstPurchaseShown: showsFirstPurchase,
        freight:
          serviceId !== null && charge ? { serviceId, expectedPrice: charge.shipping } : undefined,
        items: items.map((i) => ({ variantId: i.variantId, qty: i.qty })),
      });
    } catch (error) {
      // Sem isto o botão ficava em "Finalizando…" para sempre.
      console.error("[CheckoutWizard] createOrderAction falhou", error);
      tab?.close();
      toast.error("Não consegui falar com a loja", {
        description: "Confira sua conexão e recarregue a página antes de tentar de novo.",
      });
      return;
    } finally {
      setSubmitting(false);
    }

    if (!result.ok) {
      tab?.close();
      // The coupon stopped applying between the summary and the order:
      // off it comes, the summary shows the real total, and the shopper
      // decides again.
      if (result.couponRejected) coupon.remove();
      if (result.firstPurchaseRejected) setFirstPurchase(null);
      // The freight changed under the shopper: back to the Frete step with
      // fresh options.
      if (result.freightChanged) {
        setQuotedFor(null);
        setStep(2);
      }
      if (result.contactInvalid) {
        setContactTouched(true);
        setStep(1);
      }
      if (result.addressInvalid) setStep(2);
      toast.error(result.message);
      return;
    }

    clear();
    toast.success("Pedido criado!");

    if (result.payment?.kind === "mercadopago") {
      window.location.href = result.payment.url;
      return;
    }

    if (result.payment?.kind === "whatsapp") {
      if (!tab || tab.closed) {
        window.location.href = result.payment.url;
        return;
      }
      tab.location.href = result.payment.url;
    } else {
      tab?.close();
    }

    router.push(`/pedido/${result.orderId}`);
  }

  if (isHydrated && items.length === 0) {
    return (
      <EmptyState
        title="Sua sacola está vazia"
        description="Adicione produtos à sacola antes de continuar para o checkout."
        actionLabel="Ver coleção"
        actionHref="/colecao"
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-[1fr_380px]">
      <div>
        {/* On a phone only the current step keeps its name on screen (the
            others stay readable to screen readers): the four names side by
            side are wider than a 375px screen and pushed the whole page
            sideways. */}
        <ol className="mb-10 flex items-center gap-3 sm:gap-4">
          {([1, 2, 3] as Step[]).map((s) => (
            <li key={s} aria-current={s === step ? "step" : undefined} className="flex items-center gap-2">
              <span
                className={`flex size-7 items-center justify-center rounded-full border text-xs ${
                  s === step
                    ? "border-fg bg-fg text-bg"
                    : s < step
                      ? "border-fg text-fg"
                      : "border-line text-ink-muted"
                }`}
              >
                {s}
              </span>
              <span
                className={`text-xs font-semibold uppercase tracking-wide ${
                  s === step ? "text-fg" : "sr-only text-muted-foreground sm:not-sr-only"
                }`}
              >
                {STEP_LABELS[s]}
              </span>
            </li>
          ))}
        </ol>

        {step === 1 && (
          <div>
            <h2 className="mb-6 text-xl font-bold text-fg">Seus dados</h2>
            {/* Os campos só entram com a página pronta: o que fosse digitado
                antes disso se perdia. */}
            {!isHydrated ? (
              <p className="text-sm text-ink-muted">Carregando…</p>
            ) : (
              <form
                className="flex max-w-sm flex-col gap-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  setContactTouched(true);
                  if (contactCheck.success && cpfValid) setStep(2);
                }}
              >
                <div className="flex flex-col gap-2">
                  <Label htmlFor="checkout-email">E-mail</Label>
                  <Input
                    id="checkout-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="seuemail@exemplo.com"
                    value={contact.email}
                    onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))}
                  />
                  <p className="text-xs text-ink-muted">Enviamos a confirmação do pedido para este e-mail.</p>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="checkout-name">Nome completo</Label>
                  <Input
                    id="checkout-name"
                    autoComplete="name"
                    value={contact.name}
                    onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="checkout-phone">Celular / WhatsApp</Label>
                  <Input
                    id="checkout-phone"
                    type="tel"
                    autoComplete="tel-national"
                    inputMode="numeric"
                    placeholder="(00) 00000-0000"
                    value={contact.phone}
                    onChange={(e) => setContact((c) => ({ ...c, phone: formatPhone(e.target.value) }))}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="checkout-cpf">CPF</Label>
                  <Input
                    id="checkout-cpf"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="000.000.000-00"
                    value={cpf}
                    onChange={(e) => setCpf(formatCpf(e.target.value))}
                    aria-invalid={cpf.length === 14 && !cpfValid}
                  />
                  <p className="text-xs text-ink-muted">
                    {cpf.length === 14 && !cpfValid
                      ? "CPF inválido. Confira os números."
                      : "Necessário para a nota e a etiqueta de envio."}
                  </p>
                </div>
                {contactTouched && (contactError || !cpfValid) && (
                  <p className="text-sm text-red-600" role="alert">
                    {contactError ?? "Informe um CPF válido."}
                  </p>
                )}
                <Button type="submit" size="xl">
                  Continuar
                </Button>
              </form>
            )}
          </div>
        )}

        {step > 1 && showsFirstPurchase && discount && (
          <p className="mb-6 rounded-lg border border-buy/40 bg-buy/5 px-4 py-3 text-sm text-fg" role="status">
            Primeira compra: você ganhou{" "}
            <strong>{couponOfferLabel(discount.offer).replace(/^-(.+?)(?= e |$)/, "$1 de desconto")}</strong>,
            já aplicado no pedido.
          </p>
        )}

        {step === 2 && (
          <div>
            <h2 className="mb-6 text-xl font-bold text-fg">Endereço de entrega</h2>
            <AddressFields value={address} onChange={setAddress} idPrefix="checkout" />

            <div className="mt-10">
              <h3 className="mb-4 text-base font-bold text-fg">Frete</h3>
              {!cepReady ? (
                <p className="text-sm text-ink-muted">
                  Digite o CEP para ver as opções de entrega.
                </p>
              ) : quoting || revising ? (
                <p className="text-sm text-ink-muted">Calculando o frete para o CEP {address.cep}…</p>
              ) : quoteError ? (
                <div className="rounded-lg border border-line p-4 text-sm">
                  <p className="text-fg">{quoteError}</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => (pageOutdated ? window.location.reload() : void loadQuotes())}>
                    {pageOutdated ? "Recarregar" : "Tentar de novo"}
                  </Button>
                </div>
              ) : quotes ? (
                <div className="flex flex-col gap-3" role="radiogroup" aria-label="Opções de frete">
                  {quotes.map((quote) => {
                    const price = freightCharge(quotes, quote.serviceId, freeShippingApplies);
                    const selected = serviceId === quote.serviceId;
                    return (
                      <label
                        key={quote.serviceId}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border p-4 text-sm transition-colors duration-150 ease-out ${
                          selected ? "border-fg" : "border-line hover:border-ink-muted"
                        }`}
                      >
                        <input
                          type="radio"
                          name="freight-option"
                          checked={selected}
                          onChange={() => setServiceId(quote.serviceId)}
                          className="accent-fg"
                        />
                        <span className="min-w-0 flex-1">
                          {[quote.company, quote.name].filter(Boolean).join(" ")}
                          <span className="block text-xs text-ink-muted">
                            {isLocalDelivery(quote.serviceId)
                              ? "Entregue pela loja, sem custo"
                              : `Até ${quote.deliveryDays} ${quote.deliveryDays === 1 ? "dia útil" : "dias úteis"} após a postagem`}
                          </span>
                        </span>
                        <span
                          className={
                            price?.shippingMode === "free" ? "font-semibold text-buy" : "font-semibold text-fg"
                          }
                        >
                          {price?.shippingMode === "free" ? "Grátis" : formatCurrency(price?.shipping ?? quote.price)}
                        </span>
                      </label>
                    );
                  })}
                  {freeShippingApplies && quotes.length > 1 && (
                    <p className="text-xs text-ink-muted">O frete grátis vale para a opção mais barata.</p>
                  )}
                </div>
              ) : null}
            </div>

            <div className="mt-8 flex gap-3">
              <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                Voltar
              </Button>
              <Button
                size="lg"
                onClick={() => setStep(3)}
                disabled={Boolean(addressError) || !charge || quoting || quotedFor !== quoteKey}
              >
                Ir para o pagamento
              </Button>
            </div>
            {addressError && charge && (
              <p className="mt-3 text-sm text-ink-muted">Falta completar o endereço: {addressError}.</p>
            )}
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 className="mb-6 text-xl font-bold text-fg">Pagamento</h2>

            {charge && (
              <p className="mb-4 max-w-sm text-sm text-ink-muted">
                Frete:{" "}
                <span className="text-fg">
                  {[chosenQuote?.company, chosenQuote?.name].filter(Boolean).join(" ")}{" "}
                  — {charge.shippingMode === "free" ? "grátis" : formatCurrency(charge.shipping)}
                </span>
              </p>
            )}

            {canPayOnline ? (
              <>
                <p className="mb-4 max-w-sm text-sm text-ink-muted">
                  Escolha como quer finalizar. O pedido é registrado do mesmo
                  jeito nos dois casos.
                </p>
                <div className="flex flex-col gap-3">
                  {(Object.keys(CHECKOUT_METHODS) as CheckoutMethod[]).map((option) => {
                    const info = CHECKOUT_METHODS[option];
                    return (
                      <label
                        key={option}
                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 text-sm transition-colors duration-150 ease-out ${
                          checkoutMethod === option
                            ? "border-fg"
                            : "border-line hover:border-ink-muted"
                        }`}
                      >
                        <input
                          type="radio"
                          name="checkout-method"
                          checked={checkoutMethod === option}
                          onChange={() => setCheckoutMethod(option)}
                          className="mt-0.5 accent-fg"
                        />
                        <span>
                          {info.label}
                          <span className="block text-xs text-ink-muted">
                            {info.description}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="max-w-sm text-sm text-ink-muted">
                Ao confirmar, você será direcionado ao WhatsApp para concluir o
                pagamento com a GC Concept.
              </p>
            )}

            <div className="mt-8 flex gap-3">
              <Button variant="outline" size="lg" onClick={() => setStep(2)}>
                Voltar
              </Button>
              <Button
                size="lg"
                className="bg-buy text-on-buy hover:bg-buy-hover"
                onClick={requestFinish}
                disabled={submitting || revising || !charge}
              >
                {submitting ? "Finalizando…" : "Finalizar pedido"}
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={couponAsk} onOpenChange={setCouponAsk}>
        <DialogContent
          className="storefront-theme bg-card text-fg sm:max-w-md"
          // No focus on the coupon box when this opens: on a phone the
          // keyboard came up and covered the finish button, and shoppers
          // without a coupon tapped around it and lost the checkout.
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Você tem cupom de desconto?</DialogTitle>
            <DialogDescription>Se não tiver, é só finalizar.</DialogDescription>
          </DialogHeader>
          {coupon.applied ? (
            <Button
              size="lg"
              className="h-12 w-full bg-buy text-base text-on-buy hover:bg-buy-hover"
              onClick={() => void handleFinish()}
              disabled={submitting}
            >
              Finalizar com o cupom
            </Button>
          ) : (
            <Button
              size="lg"
              className="h-12 w-full bg-buy text-base text-on-buy hover:bg-buy-hover"
              onClick={() => void handleFinish()}
              disabled={submitting || coupon.loading}
            >
              Não tenho cupom, finalizar pedido
            </Button>
          )}
          <div className="border-t border-line pt-4">
            <CouponField coupon={coupon} />
          </div>
        </DialogContent>
      </Dialog>

      <OrderSummary
        items={revised}
        subtotal={subtotal}
        shippingMode={shippingMode}
        shipping={shipping}
        shippingPending={charge ? undefined : "calculado na entrega"}
        discount={discount}
      />
    </div>
  );
}
