import { describe, expect, it } from "vitest";
import { applyFreeShippingCep, isFreeShippingCep } from "@/lib/shipping/free-ceps";

describe("frete grátis por CEP", () => {
  it("reconhece o CEP de Porto-PI, com ou sem traço", () => {
    expect(isFreeShippingCep("64145-000")).toBe(true);
    expect(isFreeShippingCep("64145000")).toBe(true);
    expect(isFreeShippingCep("64000-000")).toBe(false);
  });

  it("aceita faixas", () => {
    expect(isFreeShippingCep("64050-100", ["64000000-64099999"])).toBe(true);
    expect(isFreeShippingCep("64100-000", ["64000000-64099999"])).toBe(false);
  });

  it("zera só a opção mais barata", () => {
    const quotes = [
      { serviceId: 1, price: 30 },
      { serviceId: 2, price: 18 },
    ];
    expect(applyFreeShippingCep("64145-000", quotes)).toEqual([
      { serviceId: 1, price: 30 },
      { serviceId: 2, price: 0 },
    ]);
    expect(applyFreeShippingCep("01310-100", quotes)).toBe(quotes);
  });
});
