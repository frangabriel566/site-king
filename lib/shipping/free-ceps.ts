/**
 * CEPs the store delivers itself, free: no Melhor Envio quote and no
 * label. Each entry is one CEP (8 digits) or a range "início-fim"
 * (e.g. "64000000-64099999" for a whole city). To add a place, add a
 * line here.
 */
export const FREE_SHIPPING_CEPS: readonly string[] = [
  "64145000", // Porto-PI
];

/** The service id an order records for the store's own free delivery.
 * Melhor Envio ids start at 1, so 0 never clashes with a carrier. */
export const LOCAL_DELIVERY_SERVICE_ID = 0;

export function isLocalDelivery(serviceId: number | string | null | undefined): boolean {
  return serviceId !== null && serviceId !== undefined && String(serviceId) === String(LOCAL_DELIVERY_SERVICE_ID);
}

const normalizeCep = (cep: string) => cep.replace(/\D/g, "");

export function isFreeShippingCep(rawCep: string, list: readonly string[] = FREE_SHIPPING_CEPS): boolean {
  const cep = normalizeCep(rawCep);
  if (cep.length !== 8) return false;
  const value = Number(cep);
  return list.some((entry) => {
    const [start, end = start] = entry.split("-").map((part) => normalizeCep(part));
    return value >= Number(start) && value <= Number(end);
  });
}

/** The one option shown for a free CEP: the store's own delivery. */
export function localDeliveryQuote() {
  return {
    serviceId: LOCAL_DELIVERY_SERVICE_ID,
    name: "Entrega local",
    company: "GC Concept",
    companyPicture: null,
    price: 0,
    deliveryDays: 0,
  };
}
