import type { ProductBundle } from "@/lib/products/bundle";

export type CartItem = {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  color: string;
  size: string;
  price: number;
  image: string | null;
  qty: number;
  /** "Leve N por X" as it was when added; the bag asks for today's. */
  bundle?: ProductBundle;
};
