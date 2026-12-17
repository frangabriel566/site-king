import { describe, expect, it } from "vitest";
import { formatPhone, formatUf } from "@/lib/format";

describe("preenchimento automático do checkout", () => {
  it("tira o +55 do telefone", () => {
    expect(formatPhone("+55 86 99999-1234")).toBe("(86) 99999-1234");
    expect(formatPhone("+55 86 3222-1234")).toBe("(86) 3222-1234");
  });
  it("mantém o DDD 55 (RS) sem código do país", () => {
    expect(formatPhone("55999991234")).toBe("(55) 99999-1234");
  });
  it("troca o nome do estado pela sigla", () => {
    expect(formatUf("Piauí")).toBe("PI");
    expect(formatUf("São Paulo")).toBe("SP");
    expect(formatUf("pi")).toBe("PI");
  });
});
