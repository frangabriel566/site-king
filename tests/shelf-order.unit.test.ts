import { describe, expect, it } from "vitest";
import { planShelfOrder } from "@/lib/products/shelf-order";

const shelf = (n: number) => Array.from({ length: n }, (_, i) => ({ product_id: `p${i + 1}`, position: i + 1 }));
const order = (plan: Map<string, number>) => [...plan].sort((a, b) => a[1] - b[1]).map(([id]) => id);

describe("planShelfOrder", () => {
  it("new product at 6 goes right after the 5th and pushes the rest down", () => {
    const plan = planShelfOrder(shelf(10), "novo", 6);
    expect(order(plan)).toEqual(["p1", "p2", "p3", "p4", "p5", "novo", "p6", "p7", "p8", "p9", "p10"]);
    expect(plan.get("p6")).toBe(7);
    expect(plan.get("p10")).toBe(11);
  });

  it("moving a product from 9 to 3", () => {
    const plan = planShelfOrder(shelf(10), "p9", 3);
    expect(order(plan)).toEqual(["p1", "p2", "p9", "p3", "p4", "p5", "p6", "p7", "p8", "p10"]);
  });

  it("moving a product from 2 to 6", () => {
    const plan = planShelfOrder(shelf(10), "p2", 6);
    expect(order(plan)).toEqual(["p1", "p3", "p4", "p5", "p6", "p2", "p7", "p8", "p9", "p10"]);
  });

  it("a number past the end puts it last", () => {
    expect(planShelfOrder(shelf(3), "novo", 50).get("novo")).toBe(4);
  });

  it("clearing the number closes the gap", () => {
    const plan = planShelfOrder(shelf(4), "p2", null);
    expect(order(plan)).toEqual(["p1", "p3", "p4"]);
    expect(plan.get("p3")).toBe(2);
  });

  it("renumbers gaps and ties", () => {
    const plan = planShelfOrder(
      [
        { product_id: "a", position: 1 },
        { product_id: "b", position: 4 },
        { product_id: "c", position: 4 },
      ],
      "novo",
      2,
    );
    expect(order(plan)).toEqual(["a", "novo", "b", "c"]);
  });
});
