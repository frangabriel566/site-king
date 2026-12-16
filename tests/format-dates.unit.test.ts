import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "@/lib/format";

describe("datas no relógio da loja (UTC-3)", () => {
  it("a hora e o dia são os da loja, não os do servidor", () => {
    expect(formatDateTime("2026-12-16T09:55:00.000Z")).toBe("16/12/2026, 06:55");
    expect(formatDateTime("2026-12-16T01:30:00.000Z")).toBe("15/12/2026, 22:30");
    expect(formatDate("2026-12-16T01:30:00.000Z")).toBe("15/12/2026");
  });

  it("um dia sem hora (aniversário) não muda", () => {
    expect(formatDate("1990-05-20")).toBe("20/05/1990");
  });
});
