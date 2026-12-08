import type { Metadata } from "next";
import { getBarcodeLabels, isFactoryCode } from "@/lib/data/barcodes";
import { formatCurrency, formatVariantLabel } from "@/lib/format";
import { BarcodeSheet, type SheetLabel } from "./barcode-sheet";

export const metadata: Metadata = { title: "Folha de códigos — Painel" };

/**
 * "Folha de códigos": um código de barras por cor/tamanho, em folha A4, para
 * imprimir em qualquer impressora comum e deixar no balcão. Na venda da loja
 * (Vendas loja → Nova venda) é só bipar o código da folha. Peças que já
 * vieram com código de fábrica ficam de fora — bipa-se a própria etiqueta —,
 * a não ser que se peça "todas".
 */
export default async function BarcodeSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ produto?: string; todas?: string }>;
}) {
  const { produto, todas } = await searchParams;
  const all = await getBarcodeLabels(produto || undefined);
  const showAll = Boolean(produto) || todas === "1";
  const labels: SheetLabel[] = all
    .filter((label) => showAll || !isFactoryCode(label.code))
    .map((label) => ({
      id: label.variantId,
      name: label.name,
      variant: formatVariantLabel(label.color, label.size),
      price: formatCurrency(label.price),
      code: label.code,
      stock: label.stock,
    }));
  const factory = all.length - all.filter((label) => !isFactoryCode(label.code)).length;

  return (
    <BarcodeSheet
      labels={labels}
      singleProduct={Boolean(produto)}
      showAll={showAll}
      hiddenFactory={showAll ? 0 : factory}
    />
  );
}
