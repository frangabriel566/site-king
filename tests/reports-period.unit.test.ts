import { describe, expect, it } from "vitest";
import { resolveReportPeriod } from "@/lib/reports/period";

// 03/12/2026 às 15:00 em Teresina (UTC-3).
const NOW = new Date("2026-12-03T18:00:00.000Z");

describe("resolveReportPeriod — fechamento de caixa", () => {
  it("hoje cobre só o dia de hoje", () => {
    expect(resolveReportPeriod({ periodo: "hoje" }, NOW)).toMatchObject({
      range: "hoje",
      start: "2026-12-03T03:00:00.000Z",
      end: "2026-12-04T03:00:00.000Z",
      label: "03/12/2026",
      bucketFormat: "%Y-%m-%d",
    });
  });

  it("ontem e anteontem cobrem um dia inteiro cada", () => {
    expect(resolveReportPeriod({ periodo: "ontem" }, NOW)).toMatchObject({
      start: "2026-12-02T03:00:00.000Z",
      end: "2026-12-03T03:00:00.000Z",
      label: "02/12/2026",
    });
    expect(resolveReportPeriod({ periodo: "anteontem" }, NOW)).toMatchObject({
      start: "2026-12-01T03:00:00.000Z",
      end: "2026-12-02T03:00:00.000Z",
      label: "01/12/2026",
    });
  });

  it("vira o dia pelo relógio da loja, não pelo UTC", () => {
    // 23:30 de 03/12 em Teresina = 02:30 UTC de 04/12.
    const late = new Date("2026-12-04T02:30:00.000Z");
    expect(resolveReportPeriod({ periodo: "hoje" }, late).label).toBe("03/12/2026");
  });

  it("1 semana continua igual", () => {
    expect(resolveReportPeriod({}, NOW).label).toBe("27/11/2026 a 03/12/2026");
  });
});
