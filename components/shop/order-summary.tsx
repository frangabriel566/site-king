"use client";

import { SafeImage } from "@/components/shop/safe-image";
import { formatCurrency, formatVariantLabel } from "@/lib/format";
import { OrderTotals } from "@/components/shop/order-totals";
import type { AppliedCoupon } from "@/lib/hooks/use-bag-coupon";
import type { RevisedItem } from "@/lib/data/checkout";
import type { ShippingMode } from "@/lib/shipping-mode";

/**
 * The checkout's summary: what is being bought and the same totals block
 * as the bag. The coupon is asked for when the shopper finishes (the
 * checkout's "Você tem cupom de desconto?"); one applied in the bag comes
 * along and shows here as the discount line. The coupon's amount is the server's answer
 * (useBagCoupon); createOrderAction checks it again before recording it.
 */
export function OrderSummary({
  items,
  subtotal,
  shippingMode,
  shipping,
  shippingPending,
  discount,
}: {
  items: RevisedItem[];
  subtotal: number;
  shippingMode: ShippingMode;
  shipping?: number;
  shippingPending?: string;
  /** The coupon applied, or the "Primeira compra" discount. */
  discount: AppliedCoupon | null;
}) {
  return (
    <div className="h-fit rounded-lg border border-line p-6">
      <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Resumo do pedido
      </p>

      <ul className="mb-6 flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.variantId} className="flex items-center gap-3 text-sm">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-md bg-surface">
              {item.image && (
                <SafeImage src={item.image} alt="" fill sizes="56px" className="object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate">{item.name}</p>
              <p className="text-xs text-ink-muted">
                {[formatVariantLabel(item.color, item.size), `Qtd. ${item.availableQty}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <span>{formatCurrency(item.price * item.availableQty)}</span>
          </li>
        ))}
      </ul>

      <OrderTotals
        subtotal={subtotal}
        itemCount={items.reduce((sum, item) => sum + item.availableQty, 0)}
        coupon={discount}
        shippingMode={shippingMode}
        shipping={shipping}
        shippingPending={shippingPending}
        className="border-t border-line pt-5"
      />
    </div>
  );
}
