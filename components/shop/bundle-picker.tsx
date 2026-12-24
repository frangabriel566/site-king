"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { SafeImage } from "@/components/shop/safe-image";
import { WhatsAppBuyButton } from "@/components/shop/whatsapp-buy-button";
import { useShopConfig } from "@/components/shop/shop-config-provider";
import { Button } from "@/components/ui/button";
import { useCart } from "@/lib/cart/context";
import { SIMPLE_VARIANT_SIZE, SIZE_ORDER, isColorlessVariant } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { roundMoney } from "@/lib/money";
import type { ProductWithRelations } from "@/lib/data/products";
import type { ProductColor } from "@/lib/product-gallery";
import type { ProductBundle } from "@/lib/products/bundle";

type Variant = ProductWithRelations["product_variants"][number];

function sizeRank(size: string): number {
  const index = (SIZE_ORDER as readonly string[]).indexOf(size);
  return index >= 0 ? index : 100 + (Number(size) || 900);
}

/**
 * "Leve 3 por R$ 100": pick the size, then tap the colors until the places
 * are full, like picking pizza flavors: a color taken leaves the list, and
 * comes back if its place is emptied. The size can change between taps.
 */
export function BundlePicker({
  product,
  colors,
  bundle,
  mainImage,
  couponCode,
  whatsappEnabled,
  onColorChange,
}: {
  product: ProductWithRelations;
  colors: ProductColor[];
  bundle: ProductBundle;
  mainImage: string | null;
  couponCode: string | null;
  whatsappEnabled: boolean;
  /** Shows the tapped color in the gallery. */
  onColorChange: (color: string) => void;
}) {
  const { items: bagItems, addItem, open } = useCart();
  const { checkoutOpen } = useShopConfig();
  const router = useRouter();
  const [picked, setPicked] = useState<Variant[]>([]);
  const [error, setError] = useState<string | null>(null);

  const variants = product.product_variants;
  const sizes = [...new Set(variants.map((v) => v.size))].sort((a, b) => sizeRank(a) - sizeRank(b));
  const hasSizes = sizes.some((size) => size !== SIMPLE_VARIANT_SIZE);
  const [size, setSize] = useState<string | null>(sizes.length === 1 ? sizes[0] : null);

  const full = picked.length >= bundle.qty;
  const missing = bundle.qty - picked.length;
  const saving = roundMoney(product.price * bundle.qty - bundle.price);

  // Fewer colors in stock than places: only then can a color repeat, or
  // the promotion could never be filled.
  const inStock = colors.filter(({ color }) =>
    variants.some((v) => v.color === color && v.stock > 0),
  );
  const canRepeat = inStock.length < bundle.qty;
  const options = canRepeat
    ? colors
    : colors.filter(({ color }) => !picked.some((v) => v.color === color));

  // What is left of a variant, counting the places already taken here.
  const left = (variant: Variant) =>
    variant.stock - picked.filter((v) => v.id === variant.id).length;

  // Never another color's photo: without one, the place shows the color.
  const photoOf = (variant: Variant) =>
    variant.image_url ??
    variants.find((v) => v.color === variant.color && v.image_url)?.image_url ??
    (colors.length > 1 ? null : mainImage);
  const labelOf = (variant: Variant) =>
    [
      isColorlessVariant(variant.color) ? "" : variant.color,
      variant.size === SIMPLE_VARIANT_SIZE ? "" : variant.size,
    ]
      .filter(Boolean)
      .join(" · ");

  function pick(color: string) {
    onColorChange(color);
    if (full) return;
    if (!size) {
      setError("Escolha o tamanho primeiro.");
      return;
    }
    const variant = variants.find((v) => v.color === color && v.size === size);
    if (!variant || left(variant) <= 0) return;
    setError(null);
    setPicked((prev) => [...prev, variant]);
  }

  /** The places as bag lines (the same variant twice is one line of 2). */
  function lines(): { variant: Variant; qty: number }[] | null {
    if (!full) {
      setError(
        `Escolha mais ${missing} ${missing === 1 ? "peça" : "peças"} para fechar a promoção.`,
      );
      return null;
    }
    const byId = new Map<string, { variant: Variant; qty: number }>();
    for (const variant of picked) {
      const line = byId.get(variant.id);
      if (line) line.qty += 1;
      else byId.set(variant.id, { variant, qty: 1 });
    }
    return [...byId.values()];
  }

  function addToBag(goToCheckout: boolean) {
    const chosen = lines();
    if (!chosen) return;
    // The bag may already hold some of these: together they can't pass the stock.
    const short = chosen.find(({ variant, qty }) => {
      const inBag = bagItems.find((item) => item.variantId === variant.id)?.qty ?? 0;
      return inBag + qty > variant.stock;
    });
    if (short) {
      setError(`${labelOf(short.variant)} já está na sua sacola e não há mais unidades.`);
      return;
    }
    for (const { variant, qty } of chosen) {
      addItem({
        variantId: variant.id,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        color: variant.color,
        size: variant.size,
        price: product.price,
        image: photoOf(variant) ?? mainImage,
        qty,
        bundle,
      });
    }
    setPicked([]);
    if (goToCheckout) {
      router.push(checkoutOpen ? "/checkout" : "/sacola");
      return;
    }
    toast.success(`${bundle.qty} peças na sacola por ${formatCurrency(bundle.price)}`, {
      action: { label: "Ver sacola", onClick: open },
    });
  }

  return (
    <section
      aria-label={`Promoção leve ${bundle.qty} por ${formatCurrency(bundle.price)}`}
      className="mt-5 rounded-lg border-2 border-buy p-4 sm:mt-6"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Promoção</p>
      <h2 className="mt-1 text-xl font-extrabold leading-tight text-fg">
        Leve {bundle.qty} por {formatCurrency(bundle.price)}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Você economiza {formatCurrency(saving)}. Escolha{" "}
        {hasSizes ? "o tamanho e toque nas cores" : "as cores"}.
      </p>

      {hasSizes && (
        <div className="mt-4">
          <p className="mb-2 text-sm text-muted-foreground">
            <span className="font-semibold text-fg">Tamanho:</span> {size ?? "selecione"}
          </p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((option) => {
              const soldOut = !variants.some((v) => v.size === option && v.stock > 0);
              return (
                <button
                  key={option}
                  type="button"
                  disabled={soldOut}
                  aria-pressed={size === option}
                  aria-label={
                    soldOut ? `Promoção: ${option}, esgotado` : `Promoção: tamanho ${option}`
                  }
                  onClick={() => {
                    setSize(option);
                    setError(null);
                  }}
                  className={`h-11 min-w-11 rounded-md border px-3 text-base font-semibold transition-colors ${
                    soldOut
                      ? "cursor-not-allowed border-line bg-surface text-muted-foreground/70 line-through"
                      : size === option
                        ? "border-fg bg-fg text-bg"
                        : "border-line text-fg hover:border-fg"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {full ? null : colors.length > 0 ? (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {options.map(({ color, color_hex, image_url }) => {
            const variant = size
              ? variants.find((v) => v.color === color && v.size === size)
              : undefined;
            const unavailable = size
              ? !variant || left(variant) <= 0
              : !variants.some((v) => v.color === color && v.stock > 0);
            const count = picked.filter((v) => v.color === color).length;
            return (
              <button
                key={color}
                type="button"
                disabled={unavailable}
                onClick={() => pick(color)}
                aria-label={`Adicionar ${color} à promoção`}
                className={`flex min-w-0 flex-col gap-1 text-left ${unavailable && count === 0 ? "opacity-40" : ""} disabled:cursor-not-allowed`}
              >
                <span
                  className={`relative block aspect-square w-full overflow-hidden rounded-md border-2 ${count > 0 ? "border-fg" : "border-line"}`}
                  style={!image_url && color_hex ? { backgroundColor: color_hex } : undefined}
                >
                  {image_url && (
                    <SafeImage
                      src={image_url}
                      alt=""
                      fill
                      sizes="140px"
                      className="object-cover"
                      fallbackLabel={color.trim().charAt(0).toUpperCase()}
                    />
                  )}
                  {count > 0 && (
                    <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-fg text-[11px] font-bold text-bg">
                      {count}
                    </span>
                  )}
                </span>
                <span className="line-clamp-2 text-xs font-medium leading-tight text-fg">{color}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="mt-4 w-full"
          onClick={() => pick(variants[0].color)}
        >
          <Plus className="size-4" aria-hidden="true" /> Adicionar peça
        </Button>
      )}

      <p className="mt-4 text-sm font-semibold text-fg" aria-live="polite">
        {full
          ? "Pronto! Suas peças:"
          : `Escolhidas: ${picked.length} de ${bundle.qty}`}
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {Array.from({ length: bundle.qty }, (_, index) => {
          const variant = picked[index];
          if (!variant) {
            return (
              <li
                key={index}
                className="flex h-12 items-center rounded-md border border-dashed border-line px-3 text-sm text-muted-foreground"
              >
                Peça {index + 1}
              </li>
            );
          }
          const photo = photoOf(variant);
          return (
            <li key={index} className="flex h-12 items-center gap-3 rounded-md border border-line pl-1">
              <span
                className="relative size-10 shrink-0 overflow-hidden rounded bg-surface"
                style={!photo && variant.color_hex ? { backgroundColor: variant.color_hex } : undefined}
              >
                {photo && <SafeImage src={photo} alt="" fill sizes="40px" className="object-cover" />}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
                {labelOf(variant) || `Peça ${index + 1}`}
              </span>
              <button
                type="button"
                aria-label={`Tirar ${labelOf(variant) || `peça ${index + 1}`}`}
                onClick={() => {
                  setPicked((prev) => prev.filter((_, i) => i !== index));
                  setError(null);
                }}
                className="flex size-11 shrink-0 items-center justify-center text-muted-foreground hover:text-fg"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-alert">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        <Button
          size="xl"
          className="w-full bg-buy text-on-buy hover:bg-buy-hover"
          onClick={() => addToBag(true)}
        >
          Comprar {bundle.qty} por {formatCurrency(bundle.price)}
        </Button>
        <Button size="xl" variant="outline" className="w-full" onClick={() => addToBag(false)}>
          Adicionar as {bundle.qty} à sacola
        </Button>
        {whatsappEnabled && (
          <WhatsAppBuyButton
            couponCode={couponCode}
            getItems={() =>
              lines()?.map(({ variant, qty }) => ({ variantId: variant.id, qty })) ?? null
            }
          />
        )}
      </div>
    </section>
  );
}
