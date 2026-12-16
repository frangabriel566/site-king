/**
 * "Primeira compra": the coupon that applies by itself.
 *
 * It is an ordinary row of `coupons` with this reserved code — so its
 * value, validity, minimum, on/off and uses are the panel's, and an order
 * records it like any other. What is different: nobody types it. The
 * checkout applies it when neither the CPF nor the phone has bought before
 * (lib/data/first-purchase.ts), and a typed code is refused.
 *
 * No `server-only`: the summary lines and the panel use it too.
 */
export const FIRST_PURCHASE_CODE = "PRIMEIRACOMPRA";

/** What the panel's button creates. */
export const FIRST_PURCHASE_DEFAULT_PERCENT = 5;

export function isFirstPurchaseCode(code: string | null | undefined): boolean {
  return code === FIRST_PURCHASE_CODE;
}

/** Who is buying; digits only. Either one is enough to recognise them. */
export type Buyer = { document?: string | null; phone?: string | null };
