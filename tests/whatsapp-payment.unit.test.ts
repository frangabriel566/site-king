import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/whatsapp/order-link", () => ({
  getStoreWhatsAppNumber: async () => "5586999999999",
}));

import { WhatsAppProvider } from "@/lib/payments/whatsapp";

async function message(color: string | null, size: string | null) {
  const { url } = await new WhatsAppProvider().createPayment({
    orderId: "o1",
    orderNumber: 27,
    subtotal: 75,
    shipping: 0,
    shippingMode: "free",
    discount: 0,
    couponCode: null,
    total: 75,
    customerName: "Cliente",
    customerEmail: "c@example.com",
    items: [{ name: "SARJA", color, size, qty: 1, unitPrice: 75 }],
  });
  return new URL(url).searchParams.get("text")!;
}

it("tells the store the color and size of each piece", async () => {
  expect(await message("Preto", "42")).toContain("• 1x SARJA (Preto · 42) — ");
});

it("adds nothing for a piece without variations", async () => {
  expect(await message(null, null)).toContain("• 1x SARJA — ");
});
