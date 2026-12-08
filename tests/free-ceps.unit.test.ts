import { describe, expect, it } from "vitest";
import { isFreeShippingCep, isLocalDelivery, localDeliveryQuote } from "@/lib/shipping/free-ceps";

describe("frete grátis por CEP (entrega local)", () => {
  it("reconhece o CEP de Porto-PI, com ou sem traço", () => {
    expect(isFreeShippingCep("64145-000")).toBe(true);
    expect(isFreeShippingCep("64145000")).toBe(true);
    expect(isFreeShippingCep("64000-000")).toBe(false);
  });

  it("aceita faixas", () => {
    expect(isFreeShippingCep("64050-100", ["64000000-64099999"])).toBe(true);
    expect(isFreeShippingCep("64100-000", ["64000000-64099999"])).toBe(false);
  });

  it("a entrega local sai grátis e não é serviço do Melhor Envio", () => {
    const quote = localDeliveryQuote();
    expect(quote.price).toBe(0);
    expect(isLocalDelivery(quote.serviceId)).toBe(true);
    expect(isLocalDelivery("0")).toBe(true);
    expect(isLocalDelivery("1")).toBe(false);
    expect(isLocalDelivery(null)).toBe(false);
  });
});
