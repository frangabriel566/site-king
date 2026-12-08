"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import JsBarcode from "jsbarcode";

export type SheetLabel = {
  id: string;
  name: string;
  variant: string | null;
  price: string;
  code: string;
  stock: number;
};

/** Code 128 lê letras, números e hífen — os SKUs gerados (SLUG-COR-TAM) —,
 * mas nada fora do ASCII (acento, ç). */
const CODE128_OK = /^[\x20-\x7E]+$/;

function Barcode({ code }: { code: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const valid = CODE128_OK.test(code);
  useEffect(() => {
    if (!ref.current || !valid) return;
    JsBarcode(ref.current, code, {
      format: "CODE128",
      width: 1.6,
      height: 52,
      margin: 10,
      displayValue: false,
      background: "#ffffff",
      lineColor: "#000000",
    });
  }, [code, valid]);
  if (!valid) {
    return <p className="text-[10px] text-red-600">Código com acento: troque o SKU para imprimir</p>;
  }
  return <svg ref={ref} className="mx-auto h-[52px] max-w-full" preserveAspectRatio="none" aria-hidden="true" />;
}

export function BarcodeSheet({
  labels,
  singleProduct,
  showAll,
  hiddenFactory,
}: {
  labels: SheetLabel[];
  singleProduct: boolean;
  showAll: boolean;
  hiddenFactory: number;
}) {
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return labels;
    return labels.filter((label) =>
      `${label.name} ${label.variant ?? ""} ${label.code}`.toLowerCase().includes(term),
    );
  }, [labels, filter]);

  return (
    <div className="min-h-screen bg-neutral-100 text-black print:bg-white">
      <style>{`@page { size: A4; margin: 8mm; }`}</style>
      <div className="mx-auto max-w-[210mm] p-4 print:hidden">
        <h1 className="text-xl font-semibold">Folha de códigos</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Imprima em qualquer impressora comum (ou numa papelaria) e deixe no balcão. Em{" "}
          <strong>Vendas loja → Nova venda</strong>, é só bipar o código da peça nesta folha.
        </p>
        {!showAll && hiddenFactory > 0 && (
          <p className="mt-2 text-sm text-neutral-600">
            {hiddenFactory} {hiddenFactory === 1 ? "peça já tem" : "peças já têm"} código de
            fábrica e {hiddenFactory === 1 ? "ficou" : "ficaram"} de fora: bipe a etiqueta da
            própria peça.{" "}
            <Link href="/admin/imprimir/codigos?todas=1" className="underline">
              Mostrar todas
            </Link>
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!singleProduct && (
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filtrar por nome, cor, tamanho…"
              className="h-10 flex-1 rounded-md border border-neutral-300 bg-white px-3 text-sm"
            />
          )}
          <button
            type="button"
            onClick={() => window.print()}
            disabled={shown.length === 0}
            className="h-10 rounded-md bg-black px-5 text-sm font-medium text-white disabled:opacity-40"
          >
            Imprimir ({shown.length})
          </button>
          <Link href="/admin/produtos" className="h-10 rounded-md border border-neutral-300 bg-white px-4 text-sm leading-10">
            Voltar
          </Link>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="mx-auto max-w-[210mm] p-4 text-sm text-neutral-600">
          Nenhuma peça com código para imprimir.
        </p>
      ) : (
        <div className="mx-auto grid max-w-[210mm] grid-cols-2 gap-0 bg-white p-[4mm] print:max-w-none print:p-0">
          {shown.map((label) => (
            <div
              key={label.id}
              className="flex break-inside-avoid flex-col gap-1 border border-dashed border-neutral-300 px-[3mm] py-[2.5mm]"
            >
              <p className="truncate text-[11px] font-semibold uppercase leading-tight">{label.name}</p>
              <div className="flex items-baseline justify-between gap-2 text-[11px] leading-tight">
                <span className="truncate">{label.variant ?? "Peça única"}</span>
                <span className="shrink-0 font-semibold">{label.price}</span>
              </div>
              <Barcode code={label.code} />
              <p className="truncate text-center font-mono text-[9px] leading-tight">{label.code}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
