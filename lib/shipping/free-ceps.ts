const normalizeCep = (cep: string) => cep.replace(/\D/g, "");

/**
 * CEPs with free shipping, whatever the bag. Each entry is one CEP
 * (8 digits) or a range "início-fim" (e.g. "64000000-64099999" for a
 * whole city). Only the cheapest Melhor Envio option is free — the
 * shopper who wants it faster pays for the faster one, as with the
 * store's other free-shipping rules.
 *
 * To add a place, add a line here.
 */
export const FREE_SHIPPING_CEPS: readonly string[] = [
  "64145000", // Porto-PI
];

export function isFreeShippingCep(rawCep: string, list: readonly string[] = FREE_SHIPPING_CEPS): boolean {
  const cep = normalizeCep(rawCep);
  if (cep.length !== 8) return false;
  const value = Number(cep);
  return list.some((entry) => {
    const [start, end = start] = entry.split("-").map((part) => normalizeCep(part));
    return value >= Number(start) && value <= Number(end);
  });
}

/** The quotes with the cheapest option zeroed, when the CEP is on the list. */
export function applyFreeShippingCep<T extends { serviceId: number; price: number }>(
  cep: string,
  quotes: T[],
  list: readonly string[] = FREE_SHIPPING_CEPS,
): T[] {
  if (quotes.length === 0 || !isFreeShippingCep(cep, list)) return quotes;
  const cheapest = quotes.reduce((best, quote) => (quote.price < best.price ? quote : best));
  return quotes.map((quote) => (quote.serviceId === cheapest.serviceId ? { ...quote, price: 0 } : quote));
}
