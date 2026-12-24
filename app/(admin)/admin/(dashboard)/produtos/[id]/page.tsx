import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductForm } from "@/components/admin/product-form";
import { updateProductAction } from "@/lib/actions/products";
import {
  getProductByIdAdmin,
  getAllVariantSkus,
  getAllProductSlugs,
  getPendingOrdersByVariant,
} from "@/lib/data/products";
import { getBundles } from "@/lib/data/bundles";
import { getAllCategoriesAdmin } from "@/lib/data/categories";
import { getAllBrandsAdmin } from "@/lib/data/brands";

export const metadata: Metadata = { title: "Editar produto — Painel" };

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [product, categories, brands, bundles] = await Promise.all([
    getProductByIdAdmin(id),
    getAllCategoriesAdmin(),
    getAllBrandsAdmin(),
    // Throws if it can't be read: an empty switch would erase it on save.
    getBundles([id]),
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
        As mesmas 4 etapas do cadastro — altere o que precisar e salve.
      </p>
      <ProductForm
        product={product}
        savedBundle={bundles[product.id] ?? null}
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
