import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { SafeImage } from "@/components/shop/safe-image";
import { Button } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/auth/guards";
import { getRestockReport } from "@/lib/data/restock";
import {
  RESTOCK_RANGES,
  resolveRestockRange,
  restockListText,
  variantLabel,
  type RestockProduct,
  type RestockRange,
  type RestockStatus,
} from "@/lib/reports/restock";
import { cn } from "@/lib/utils";
import { CopyList } from "./copy-list";

export const metadata: Metadata = { title: "Reposição — Painel" };

/** Stock and sales as they are now; never cached HTML. */
export const dynamic = "force-dynamic";

function query(range: RestockRange, category: string | null) {
  const params = new URLSearchParams({ periodo: range });
  if (category) params.set("categoria", category);
  return params.toString();
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center rounded-lg border px-3.5 text-sm transition-colors duration-150",
        active
          ? "border-gold bg-card font-semibold text-gold-text"
          : "border-line text-ink-muted hover:border-line-strong hover:text-fg",
      )}
    >
      {children}
    </Link>
  );
}

const SECTIONS: { status: RestockStatus; title: string; text: string }[] = [
  { status: "acabou", title: "Acabou e vende", text: "Sem nenhuma peça, e vendeu no período. Compre primeiro." },
  { status: "acabando", title: "Vai acabar", text: "Tem menos peças do que vendeu no período." },
  {
    status: "zerado",
    title: "Zerado, sem venda no período",
    text: "Pode não ter vendido justamente por estar em falta. Veja quanto o produto vendeu nas outras cores e tamanhos e decida.",
  },
];

function ProductCard({ product }: { product: RestockProduct }) {
  return (
    <li className="rounded-lg border border-line bg-card p-4">
      <div className="mb-3 flex items-center gap-3">
        <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-field">
          {product.image && (
            <SafeImage src={product.image} alt="" fill sizes="48px" fallbackLabel="" className="object-cover" />
          )}
        </div>
        <div className="min-w-0">
          <Link
            href={`/admin/produtos/${product.id}`}
            className="line-clamp-2 text-sm font-semibold underline-offset-4 hover:underline"
          >
            {product.name}
          </Link>
          <p className="text-xs text-ink-muted">
            {product.sold === 1 ? "1 peça vendida" : `${product.sold} peças vendidas`} no período
          </p>
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {product.lines.map((line) => (
          <li key={line.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="font-medium">{variantLabel(line.color, line.size)}</p>
              <p className="text-xs text-ink-muted tabular-nums">
                Vendeu {line.sold} · Tem {line.stock}
              </p>
            </div>
            {line.buy !== null && (
              <p className="shrink-0 rounded-md bg-accent-soft px-2.5 py-1 font-semibold tabular-nums">
                Comprar {line.buy}
              </p>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

export default async function RestockPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; categoria?: string }>;
}) {
  await requireAdminPage("/admin/reposicao");
  const params = await searchParams;
  const range = resolveRestockRange(params.periodo);
  const category = (typeof params.categoria === "string" && params.categoria) || null;
  const { report, categories } = await getRestockReport(range, category);
  const list = restockListText(report);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-label mb-2">Painel</p>
          <h1 className="text-heading text-3xl">Reposição</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-muted">
            O que comprar, pelas vendas do site e da loja física nos últimos{" "}
            {RESTOCK_RANGES[range]}. A quantidade sugerida é o que vendeu no período menos o que
            ainda tem.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {list && <CopyList text={list} />}
          <Button asChild size="lg" variant="outline">
            <a href={`/admin/reposicao/exportar?${query(range, category)}`} download>
              <Download className="size-4" aria-hidden="true" /> Baixar planilha (Excel)
            </a>
          </Button>
        </div>
      </div>

      <div className="mb-8 flex flex-col gap-4 rounded-lg border border-line p-4">
        <div className="flex flex-col gap-2">
          <p className="text-label">Vendas dos últimos</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(RESTOCK_RANGES) as RestockRange[]).map((key) => (
              <Chip key={key} href={`/admin/reposicao?${query(key, category)}`} active={key === range}>
                {RESTOCK_RANGES[key]}
              </Chip>
            ))}
          </div>
        </div>
        {categories.length > 0 && (
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-label">Categoria</p>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
              <Chip href={`/admin/reposicao?${query(range, null)}`} active={!category}>
                Todas
              </Chip>
              {categories.map((item) => (
                <Chip
                  key={item.slug}
                  href={`/admin/reposicao?${query(range, item.slug)}`}
                  active={item.slug === category}
                >
                  {item.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </div>

      <dl className="mb-8 grid grid-cols-3 gap-3">
        {[
          ["Acabou e vende", report.counts.acabou],
          ["Vai acabar", report.counts.acabando],
          ["Peças a comprar", report.pieces],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-card p-3 md:p-5">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {SECTIONS.map(({ status, title, text }) => (
        <section key={status} className="mb-10">
          <h2 className="text-lg font-semibold">
            {title} <span className="font-normal text-ink-muted">({report.counts[status]})</span>
          </h2>
          <p className="mb-4 mt-1 text-sm text-ink-muted">{text}</p>
          {report.groups[status].length === 0 ? (
            <p className="text-sm text-ink-muted">Nada aqui.</p>
          ) : (
            <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
              {report.groups[status].map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
