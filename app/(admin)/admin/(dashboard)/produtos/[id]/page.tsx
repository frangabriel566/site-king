import type { Metadata } from "next";
import Link from "next/link";
import { ScanBarcode } from "lucide-react";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/product-form";
import { updateProductAction } from "@/lib/actions/products";
import {
  getProductByIdAdmin,
  getAllVariantSkus,
  getAllProductSlugs,
  getPendingOrdersByVariant,
} from "@/lib/data/products";
import { getAllCategoriesAdmin } from "@/lib/data/categories";
import { getAllBrandsAdmin } from "@/lib/data/brands";

export const metadata: Metadata = { title: "Editar produto — Painel" };

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, categories, brands] = await Promise.all([
    getProductByIdAdmin(id),
    getAllCategoriesAdmin(),
    getAllBrandsAdmin(),
  ]);

  if (!product) notFound();

  const [existingSkus, existingSlugs, pendingOrdersByVariant] = await Promise.all([
    getAllVariantSkus(product.id),
    getAllProductSlugs(product.id),
    getPendingOrdersByVariant(product.id),
  ]);

  return (
    <div>
      <p className="text-label mb-2">Produtos</p>
      <h1 className="text-heading text-3xl">Editar produto</h1>
      <p className="mb-6 mt-2 text-sm text-ink-muted">
        As mesmas 4 etapas do cadastro — altere o que precisar e salve.{" "}
        <Link
          href={`/admin/imprimir/codigos?produto=${product.id}`}
          target="_blank"
          className="inline-flex items-center gap-1 font-medium text-fg underline underline-offset-2"
        >
          <ScanBarcode className="size-3.5" aria-hidden="true" />
          Imprimir códigos deste produto
        </Link>
      </p>
      <ProductForm
        product={product}
        categories={categories}
        brands={brands}
        existingSkus={existingSkus}
        existingSlugs={existingSlugs}
        pendingOrdersByVariant={pendingOrdersByVariant}
        action={updateProductAction.bind(null, product.id)}
      />
    </div>
  );
}
