import { describe, expect, it } from "vitest";
import { extraSlideImages, parseBannerStyle, parseExtraSlides } from "@/lib/banner-style";
import { bannerSchema } from "@/lib/validations/banner";

const texts = {
  eyebrow: "VISTA-SE COMO UM",
  eyebrowHighlight: "REI",
  headline: "Peças importadas a partir de",
  highlight: "R$ 64,90",
  subtitle: "Polos e sarjas",
  ctaLabel: "COMPRAR AGORA",
  ctaHref: "/colecao",
};
const photo = "/img/banners/11111111-1111-4111-8111-111111111111.webp";
const phone = "/img/banners/22222222-2222-4222-8222-222222222222.webp";

describe("mostrar frases e botões", () => {
  it("vem ligado em banner já salvo sem o campo", () => {
    expect(parseBannerStyle(JSON.stringify({ bgColor: "#0A0A0A" })).showTexts).toBe(true);
    const [slide] = parseExtraSlides(JSON.stringify([{ image: photo, ...texts }]), texts);
    expect(slide).toEqual({ image: photo, mobileImage: null, showTexts: true, ...texts });
    const [old] = parseExtraSlides(JSON.stringify([photo]), texts);
    expect(old.showTexts).toBe(true);
  });

  it("desligado: salva e lê de volta com as frases guardadas", () => {
    const slide = { image: photo, mobileImage: phone, showTexts: false, ...texts };
    const saved = bannerSchema.parse({ extra_slides: [slide], style: { showTexts: false } });
    expect(saved.style.showTexts).toBe(false);
    expect(parseBannerStyle(JSON.stringify(saved.style)).showTexts).toBe(false);
    expect(parseExtraSlides(JSON.stringify(saved.extra_slides), texts)).toEqual([slide]);
  });

  it("a arte do celular conta entre as imagens do banner", () => {
    const raw = JSON.stringify([{ image: photo, mobileImage: phone, showTexts: false, ...texts }]);
    expect(extraSlideImages(raw)).toEqual([photo, phone]);
  });
});
