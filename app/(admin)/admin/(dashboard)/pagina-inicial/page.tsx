import type { Metadata } from "next";
import { HomeSettingsForm } from "@/components/admin/home-settings-form";
import { BlackSettingsCard } from "@/components/admin/black-settings-card";
import { BLACK_DEFAULT_TITLE, HOME_DEFAULTS, getHomeSettingsAdmin } from "@/lib/data/home";
import { getProductOptions, getProductPhotosAdmin, getSectionProducts } from "@/lib/data/products";

export const metadata: Metadata = { title: "Página inicial — Painel" };

export default async function AdminHomePage() {
  const [home, productOptions, productPhotos, blackProducts] = await Promise.all([
    getHomeSettingsAdmin(),
    getProductOptions(),
    getProductPhotosAdmin(),
    getSectionProducts("black", 200),
  ]);

  return (
    <div>
      <p className="text-label mb-2">Painel</p>
      <h1 className="text-heading mb-2 text-3xl">Página inicial</h1>
      <p className="mb-8 max-w-2xl text-sm text-ink-muted">
        A foto do bloco KITS e os textos do topo padrão, que aparece quando nenhum banner está
        ativado em Banners. Um campo salvo vazio volta ao texto padrão.
      </p>
      <BlackSettingsCard
        enabled={home.black.enabled}
        title={home.black.title}
        defaultTitle={BLACK_DEFAULT_TITLE}
        productCount={blackProducts.length}
      />
      <HomeSettingsForm
        row={home.row}
        images={home.images}
        kitTitle={home.kit_title}
        kitProductId={home.kit_product_id}
        productPhotos={productPhotos}
        defaults={HOME_DEFAULTS}
        productOptions={productOptions}
        autoPrice={null}
      />
    </div>
  );
}
