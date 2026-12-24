"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { SafeImage } from "@/components/shop/safe-image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCart } from "@/lib/cart/context";
import { setCurrentProduct, trackViewItem } from "@/lib/analytics/events";
import { analyticsItemFromProduct } from "@/lib/analytics/items";
import { SIMPLE_VARIANT_SIZE, SIZE_ORDER, isSimpleVariant } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { discountPercent, installmentText, pixPrice } from "@/lib/shop-config";
import { useShopConfig } from "@/components/shop/shop-config-provider";
import { SizeGuideModal } from "@/components/shop/size-guide-modal";
import { FreightCalculator } from "@/components/shop/freight-calculator";
import { CouponField } from "@/components/shop/coupon-field";
import { useBagCoupon } from "@/lib/hooks/use-bag-coupon";
import { WhatsAppBuyButton } from "@/components/shop/whatsapp-buy-button";
import { TrustStrip } from "@/components/shop/trust-strip";
import { StickyBuyBar } from "@/components/shop/sticky-buy-bar";
import { Button } from "@/components/ui/button";
import type { ProductWithRelations } from "@/lib/data/products";
import { BundlePicker } from "@/components/shop/bundle-picker";
import { isWorthwhile, type ProductBundle } from "@/lib/products/bundle";
import type { ProductColor } from "@/lib/product-gallery";

export type { ProductColor };

const BADGE_LABEL: Record<string, string> = {
  lancamento: "Lançamento",
  oferta: "Oferta",
  mais_vendido: "Mais vendido",
};

export function BuyBox({
  product,
  colors,
  mainImage,
  selectedColor,
  onColorChange,
  whatsappEnabled,
  bundle,
}: {
  product: ProductWithRelations;
  /** Built by the parent (ProductMedia) so the gallery's thumbnail column
   * and these swatches always list exactly the same colors. */
  colors: ProductColor[];
  mainImage: string | null;
  /** Lifted up to the parent (ProductMedia) so selecting a color can also
   * swap the gallery to that color's photo, when one was uploaded. */
  selectedColor: string;
  onColorChange: (color: string) => void;
  /** Só há número de WhatsApp salvo nas configurações quando isto é
   * verdadeiro. Sem ele o botão não aparece — oferecer uma compra que
   * termina num erro é pior do que não oferecê-la. */
  whatsappEnabled: boolean;
  /** "Leve N por X", when the product has one (painel → Produtos). */
  bundle: ProductBundle | null;
}) {
  const { items: bagItems, addItem, open } = useCart();
  const router = useRouter();
  const config = useShopConfig();
  // The coupon alone (no bag to price here); applied, it goes with the bag.
  const productCoupon = useBagCoupon(true, "offer");
  const discount = discountPercent(product.price, product.compare_at_price);
  const installments = installmentText(product.price, config.installmentsMax);
  const pix = pixPrice(product.price, config.pixDiscountPercent);
  // Watched by the mobile buy bar: it shows only while this is off screen.
  const buyButtonRef = useRef<HTMLButtonElement>(null);
  const [isPending, startTransition] = useTransition();
  const [added, setAdded] = useState(false);
  const variants = product.product_variants;

  // view_item, once per product opened (a color or size change is the same
  // view). The product is also kept as "on screen", so a WhatsApp click
  // on this page says which product it was about.
  const viewedRef = useRef<string | null>(null);
  useEffect(() => {
    if (viewedRef.current !== product.id) {
      viewedRef.current = product.id;
      trackViewItem(analyticsItemFromProduct(product));
    }
    setCurrentProduct({ id: product.id, name: product.name });
    return () => setCurrentProduct(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 1500);
    return () => clearTimeout(timer);
  }, [added]);

  // A "produto sem variações" is stored as one variant with the sentinel
  // color/size — there's nothing for the shopper to pick, so the color
  // and size sections just don't apply.
  const isSimpleProduct =
    variants.length === 1 && isSimpleVariant(variants[0].color, variants[0].size);
  const simpleVariant = isSimpleProduct ? variants[0] : null;
  // Tamanho único em várias cores (bonés): o cliente só escolhe a cor —
  // cada cor tem uma linha só, no tamanho sentinela, então não há grade.
  const isOneSizeProduct =
    !isSimpleProduct &&
    variants.length > 0 &&
    variants.every((variant) => variant.size === SIMPLE_VARIANT_SIZE);

  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sizeSectionRef = useRef<HTMLDivElement>(null);

  // Any color change clears the chosen size — including the ones the
  // gallery makes on its own while autoplaying, which never come through
  // the swatches below.
  useEffect(() => {
    setSelectedSize(null);
    setError(null);
  }, [selectedColor]);

  const sizesForColor = useMemo(() => {
    if (isSimpleProduct) return [];
    const list = variants.filter((v) => v.color === selectedColor);
    return list.sort((a, b) => {
      const ai = SIZE_ORDER.indexOf(a.size as (typeof SIZE_ORDER)[number]);
      const bi = SIZE_ORDER.indexOf(b.size as (typeof SIZE_ORDER)[number]);
      if (ai === -1 && bi === -1) return a.size.localeCompare(b.size);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
  }, [variants, selectedColor, isSimpleProduct]);

  const selectedVariant = isSimpleProduct
    ? simpleVariant
    : isOneSizeProduct
      ? sizesForColor[0]
      : sizesForColor.find((v) => v.size === selectedSize);

  // Every size at zero is a sold-out product, not a product whose sizes all
  // happen to be disabled — say so once, plainly, instead of leaving the
  // shopper to work it out from a row of struck-through buttons.
  const allOutOfStock = variants.every((variant) => variant.stock <= 0);

  // Only while there is stock to fill it.
  const totalStock = variants.reduce((sum, variant) => sum + Math.max(variant.stock, 0), 0);
  const activeBundle = isWorthwhile(bundle, product.price) ? bundle : null;
  const showBundle = activeBundle !== null && totalStock >= activeBundle.qty;

  function buildCartItem() {
    if (!selectedVariant || selectedVariant.stock <= 0) {
      setError(
        allOutOfStock
          ? "Produto esgotado."
          : isSimpleProduct || isOneSizeProduct
            ? "Produto esgotado."
            : "Escolha um tamanho para continuar.",
      );
      // Send them to the control that's blocking the purchase rather than
      // leaving a line of red text below the fold.
      if (!isSimpleProduct && !isOneSizeProduct && !allOutOfStock) {
        sizeSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return null;
    }
    setError(null);
    // The bag has to show the colourway that was actually picked. This was
    // storing `mainImage` — the product's *first* gallery photo — so every
    // line arrived wearing the first colour on the page no matter what was
    // chosen: pick the green shirt, get a black one in the bag, with the
    // label underneath still correctly reading "Verde".
    //
    // The chosen variant's own photo first; then any photo on that
    // colourway, because the operator may have attached it to a different
    // size row of the same colour; and only then the product shot.
    const variantImage =
      selectedVariant.image_url ??
      variants.find((v) => v.color === selectedVariant.color && v.image_url)
        ?.image_url ??
      mainImage;

    return {
      variantId: selectedVariant.id,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      color: isSimpleProduct ? "" : selectedColor,
      size: isSimpleProduct ? "" : selectedVariant.size,
      price: product.price,
      image: variantImage,
      qty: 1,
      ...(activeBundle ? { bundle: activeBundle } : {}),
    };
  }

  function handleAddToBag() {
    const item = buildCartItem();
    if (!item) return;
    addItem(item);
    setAdded(true);
    // Deliberately does not open the bag. Throwing a full-screen drawer up
    // after every add ends the shopping trip at one item — the shopper has
    // to dismiss it to carry on looking. The toast confirms the add and
    // offers the bag to whoever actually wants it; everyone else stays on
    // the page they were browsing.
    toast.success("Adicionado à sacola", {
      description:
        [item.color, item.size === SIMPLE_VARIANT_SIZE ? "" : item.size]
          .filter(Boolean)
          .join(" · ") || undefined,
      action: { label: "Ver sacola", onClick: open },
    });
  }

  function handleBuyNow() {
    if (isPending) return;
    const item = buildCartItem();
    if (!item) return;
    // "Comprar agora" means "buy this one", not "one more": a shopper who
    // already pressed it (and came back from the checkout, or tapped twice
    // on a slow phone) would otherwise reach the checkout with 2, 3… of
    // the same piece. Only the "Adicionar à sacola" button stacks.
    if (!bagItems.some((i) => i.variantId === item.variantId)) addItem(item);
    startTransition(() => {
      // Checkout closed: the purchase is closed from the bag, whose
      // "Finalizar compra" creates the WhatsApp order (lib/sales-mode.ts).
      router.push(config.checkoutOpen ? "/checkout" : "/sacola");
    });
  }

  return (
    <div>
      {(product.badge || product.category) && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {product.badge && (
            <span className="inline-block rounded-full bg-gold px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-on-buy">
              {BADGE_LABEL[product.badge]}
            </span>
          )}
          {product.category && (
            <Link
              href={`/colecao?categoria=${product.category.slug}`}
              className="text-sm font-medium text-gold-text underline-offset-4 hover:underline"
            >
              Em {product.category.name}
            </Link>
          )}
        </div>
      )}

      <h1 className="text-2xl font-bold leading-tight text-fg">{product.name}</h1>
      {/* The operator's own code when there is one — a sliced uuid is a
          database id, not a reference anybody can look up. */}
      <p className="mt-1 text-xs text-muted-foreground">
        Ref. {product.manufacturer_ref || product.id.slice(0, 8).toUpperCase()}
      </p>
      {product.short_description && (
        <p className="mt-2 text-sm text-fg">{product.short_description}</p>
      )}

      <div className="mt-3 rounded-lg border border-line p-4 sm:mt-4">
        {product.compare_at_price && discount && (
          <p className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground line-through">
              {formatCurrency(product.compare_at_price)}
            </span>
            <span className="rounded bg-buy px-1.5 py-0.5 text-xs font-bold text-on-buy">
              -{discount}%
            </span>
          </p>
        )}
        <p className="mt-1 text-3xl font-extrabold leading-none text-buy">
          {formatCurrency(product.price)}
        </p>
        {installments && (
          <p className="mt-1.5 text-sm text-muted-foreground">{installments}</p>
        )}
        {pix !== null && (
          <p className="mt-1 text-sm font-semibold text-buy">
            {formatCurrency(pix)} no Pix
            <span className="ml-1 font-normal text-muted-foreground">
              ({config.pixDiscountPercent?.toLocaleString("pt-BR")}% de desconto)
            </span>
          </p>
        )}
        {product.collection && (
          <span className="mt-3 inline-block rounded-md bg-surface px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {product.collection}
          </span>
        )}
      </div>

      {showBundle && activeBundle && (
        <>
          <BundlePicker
            product={product}
            colors={colors}
            bundle={activeBundle}
            mainImage={mainImage}
            couponCode={productCoupon.applied?.code ?? null}
            whatsappEnabled={whatsappEnabled}
            onColorChange={onColorChange}
          />
          <p className="mt-6 border-t border-line pt-5 text-base font-bold text-fg">
            Ou leve só uma por {formatCurrency(product.price)}
          </p>
        </>
      )}

      {colors.length > 0 && (
        <div className="mt-5 sm:mt-6">
          <p className="mb-3 text-sm text-muted-foreground">
            <span className="font-semibold text-fg">Cor:</span> {selectedColor}
          </p>
          <div className="flex flex-wrap gap-2">
            {colors.map(({ color, color_hex, image_url }) => (
              <button
                key={color}
                type="button"
                onClick={() => onColorChange(color)}
                title={color}
                aria-label={color}
                aria-pressed={selectedColor === color}
                className={`relative flex size-14 items-center justify-center overflow-hidden rounded-md border-2 transition-colors duration-150 ease-out ${
                  selectedColor === color ? "border-gold" : "border-line hover:border-muted"
                }`}
              >
                {image_url ? (
                  // The color's own photo — same picture the gallery
                  // switches to — doubles as its swatch, like a real photo
                  // thumbnail instead of an abstract color dot.
                  <SafeImage
                    src={image_url}
                    alt={color}
                    fill
                    sizes="56px"
                    className="object-cover"
                    fallbackLabel={color.trim().charAt(0).toUpperCase()}
                  />
                ) : color_hex ? (
                  <span
                    className="size-6 rounded-full border border-line"
                    style={{ backgroundColor: color_hex }}
                    aria-hidden="true"
                  />
                ) : (
                  // No hex saved for this color — a blank gray dot would be
                  // indistinguishable from every other color-less swatch, so
                  // fall back to the color's initial letter instead of a
                  // circle that carries no information at all.
                  <span
                    className="flex size-6 items-center justify-center rounded-full border border-line bg-surface text-[10px] font-semibold text-fg"
                    aria-hidden="true"
                  >
                    {color.trim().charAt(0).toUpperCase()}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {isOneSizeProduct && (
        <p className="mt-5 text-sm text-muted-foreground sm:mt-6">
          <span className="font-semibold text-fg">Tamanho:</span> único
        </p>
      )}

      {!isSimpleProduct && !isOneSizeProduct && (
        <div
          ref={sizeSectionRef}
          className={`mt-5 scroll-mt-24 rounded-lg transition-shadow duration-200 ease-out sm:mt-6 ${
            error && !selectedSize ? "ring-2 ring-alert ring-offset-4 ring-offset-bg" : ""
          }`}
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-fg">Tamanho:</span>{" "}
              {selectedSize ?? "selecione"}
            </p>
            {/* Only when the category has a chart (Admin → Categorias). */}
            {product.category?.size_guide && (
              <SizeGuideModal guide={product.category.size_guide} selectedSize={selectedSize} />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {sizesForColor.map((variant) => {
              const outOfStock = variant.stock <= 0;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    setSelectedSize(variant.size);
                    setError(null);
                  }}
                  aria-pressed={selectedSize === variant.size}
                  aria-label={outOfStock ? `${variant.size} — esgotado` : variant.size}
                  // Big keys (48px, a full fingertip) for the one choice every
                  // purchase needs. Unavailable reads as a greyed-out key
                  // crossed by a diagonal, like a marketplace listing shows a
                  // size it can't sell, and the label is struck through too,
                  // so the state doesn't rest on colour alone.
                  className={`relative flex h-12 min-w-12 items-center justify-center overflow-hidden rounded-md border px-4 text-base font-semibold transition-colors duration-150 ease-out ${
                    outOfStock
                      ? "cursor-not-allowed border-line bg-surface text-muted-foreground/70"
                      : selectedSize === variant.size
                        ? "border-fg bg-fg text-bg"
                        : "border-line text-fg hover:border-fg"
                  }`}
                >
                  <span className={outOfStock ? "line-through" : undefined}>{variant.size}</span>
                  {outOfStock && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 [background:linear-gradient(to_top_right,transparent_calc(50%-0.5px),var(--line-strong)_calc(50%-0.5px),var(--line-strong)_calc(50%+0.5px),transparent_calc(50%+0.5px))]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {allOutOfStock && (
        <p className="mt-6 text-sm font-medium text-alert">
          Produto esgotado{isSimpleProduct || isOneSizeProduct ? "" : " em todos os tamanhos"}.
        </p>
      )}
      {error && <p className="mt-3 text-xs text-alert">{error}</p>}

      <div className="mt-5 flex flex-col gap-3 sm:mt-6">
        <Button
          ref={buyButtonRef}
          size="xl"
          className="w-full bg-buy text-on-buy hover:bg-buy-hover"
          onClick={handleBuyNow}
          disabled={isPending || allOutOfStock}
        >
          {isPending ? "Comprando…" : allOutOfStock ? "Esgotado" : "Comprar agora"}
        </Button>
        <Button
          size="xl"
          variant="outline"
          className="w-full"
          onClick={handleAddToBag}
          disabled={added || allOutOfStock}
        >
          {added ? "Adicionado ✓" : "Adicionar à sacola"}
        </Button>
        {whatsappEnabled && (
          // Reaproveita buildCartItem() de propósito: é ele que decide se
          // há uma variação escolhida e que mostra o "escolha um tamanho"
          // rolando até o seletor. Sem isso, este botão teria a própria
          // validação, e as duas iam divergir na primeira mudança.
          <WhatsAppBuyButton
            disabled={allOutOfStock}
            couponCode={productCoupon.applied?.code ?? null}
            getItems={() => {
              const item = buildCartItem();
              return item ? [{ variantId: item.variantId, qty: item.qty }] : null;
            }}
          />
        )}
      </div>

      {/* Frete, trocas e compra segura — right where the shopper decides. */}
      <TrustStrip className="mt-4" />

      {/* A mesma cotação da sacola, para uma peça. Antes isto era uma
          faixa de prazo inventada por região ("2 a 4 dias úteis") com
          preço nenhum — agora que existe motor de frete de verdade,
          manter o palpite ao lado dele seria mentir na página onde a
          decisão de compra acontece. Sem o Melhor Envio ligado a caixa
          some: toda cotação daria erro, e o frete é combinado no WhatsApp.
          O cupom vem logo abaixo, com o mesmo visual — e no lugar dela
          quando ela some. Aplicado aqui, ele já vai aplicado para a sacola
          (o código fica guardado com ela). */}
      <div className="mt-6 flex flex-col gap-6 border-t border-line pt-6">
        {config.freightQuotes && (
          <FreightCalculator items={[{ productId: product.id, quantity: 1 }]} />
        )}
        <CouponField coupon={productCoupon} />
      </div>

      {/* Not with a bundle: the bar buys one, under a shopper picking three. */}
      {!allOutOfStock && !showBundle && (
        <StickyBuyBar
          watchRef={buyButtonRef}
          price={product.price}
          compareAtPrice={discount ? product.compare_at_price : null}
          installments={installments}
          pending={isPending}
          onBuy={handleBuyNow}
        />
      )}
    </div>
  );
}
