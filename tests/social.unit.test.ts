import { describe, expect, it } from "vitest";
import { socialUrl } from "@/lib/social";

describe("link das redes sociais", () => {
  it("o TikTok e o YouTube levam o @ no endereço, o Instagram não", () => {
    for (const typed of ["gcconceptbr", "@gcconceptbr", " @gcconceptbr "]) {
      expect(socialUrl("tiktok", typed)).toBe("https://tiktok.com/@gcconceptbr");
      expect(socialUrl("youtube", typed)).toBe("https://youtube.com/@gcconceptbr");
      expect(socialUrl("instagram", typed)).toBe("https://instagram.com/gcconceptbr");
    }
  });

  it("aceita o endereço inteiro e some quando não há nada", () => {
    expect(socialUrl("tiktok", "https://www.tiktok.com/@loja")).toBe("https://www.tiktok.com/@loja");
    expect(socialUrl("instagram", "instagram.com/loja")).toBe("https://instagram.com/loja");
    for (const empty of [null, undefined, "", "  ", "@"]) expect(socialUrl("tiktok", empty)).toBeNull();
  });
});
