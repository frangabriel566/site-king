import { describe, expect, it } from "vitest";
import { partsTotal, priceLines } from "@/lib/products/bundle";
import { productSchema } from "@/lib/validations/product";

const bundles = { p: { qty: 3, price: 100 } };
const line = (qty: number, productId = "p", price = 45) => ({ productId, qty, price });
const total = (lines: ReturnType<typeof line>[]) =>
  Math.round(priceLines(lines, bundles).reduce((s, p) => s + partsTotal(p), 0) * 100) / 100;

describe("leve N por X", () => {
  it("three colors cost exactly the bundle", () => {
    expect(total([line(1), line(1), line(1)])).toBe(100);
    expect(total([line(3)])).toBe(100);
    expect(total([line(2), line(1)])).toBe(100);
  });
  it("what is left over costs the normal price", () => {
    expect(total([line(2)])).toBe(90);
    expect(total([line(4)])).toBe(145);
    expect(total([line(2), line(5)])).toBe(245);
  });
  it("other products don't count, nor a bundle that isn't cheaper", () => {
    expect(total([line(2), line(1, "q", 80)])).toBe(170);
    expect(total([line(3, "p", 30)])).toBe(90);
  });
  it("keeps every unit", () => {
    const parts = priceLines([line(2), line(5)], bundles);
    expect(parts.map((p) => p.reduce((s, x) => s + x.qty, 0))).toEqual([2, 5]);
  });
  it("the panel refuses a promotion that isn't one", () => {
    const base = { name: "Linho", slug: "linho", price: 45 };
    expect(productSchema.safeParse({ ...base, bundle: { qty: "3", price: "100" } }).success).toBe(true);
    expect(productSchema.safeParse({ ...base, bundle: { qty: "3", price: "135" } }).success).toBe(false);
    expect(productSchema.safeParse({ ...base, bundle: { qty: "3", price: "" } }).success).toBe(false);
    expect(productSchema.safeParse(base).success).toBe(true);
  });
});
