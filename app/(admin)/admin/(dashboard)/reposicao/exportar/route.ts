import { NextResponse, type NextRequest } from "next/server";
import { AdminAuthError, requireAdmin } from "@/lib/auth/guards";
import { getRestockReport } from "@/lib/data/restock";
import { csvLine, csvResponse } from "@/lib/reports/csv";
import { RESTOCK_RANGES, resolveRestockRange, type RestockStatus } from "@/lib/reports/restock";
import { isColorlessVariant, isSimpleVariant } from "@/lib/constants";
import { localToday } from "@/lib/store-sales/period";

/** Painel → Reposição → "Baixar planilha": one line per variation. */

export const dynamic = "force-dynamic";

const STATUS: Record<RestockStatus, string> = {
  acabou: "Acabou e vende",
  acabando: "Vai acabar",
  zerado: "Zerado, sem venda no período",
};

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
  } catch (error) {
    if (error instanceof AdminAuthError) {
      return NextResponse.redirect(new URL("/admin/login?next=/admin/reposicao", request.url));
    }
    throw error;
  }
  const params = request.nextUrl.searchParams;
  const range = resolveRestockRange(params.get("periodo"));
  const { report } = await getRestockReport(range, params.get("categoria") || null);

  const rows = [
    csvLine(["Reposição de estoque — GC Concept"]),
    csvLine(["Vendas dos últimos", RESTOCK_RANGES[range]]),
    "",
    csvLine(["Situação", "Produto", "Cor", "Tamanho", "Vendeu", "Tem", "Comprar"]),
    ...(Object.keys(STATUS) as RestockStatus[]).flatMap((status) =>
      report.groups[status].flatMap((product) =>
        product.lines.map((line) =>
          csvLine([
            STATUS[status],
            product.name,
            isColorlessVariant(line.color) ? "" : line.color,
            isSimpleVariant(line.color, line.size) ? "Único" : line.size,
            line.sold,
            line.stock,
            line.buy ?? "",
          ]),
        ),
      ),
    ),
  ];
  return csvResponse(rows, `reposicao-${range}-dias-${localToday(new Date())}.csv`);
}
