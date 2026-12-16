import { z } from "zod";

/**
 * The home's top banners (Painel → Banners), shared by the storefront and
 * the panel's live preview. Two kinds:
 *
 * - "editavel": the approved GC Concept art (nov/2026) — background photo,
 *   texts, fonts and colours all set in the panel;
 * - "pronto": a finished image made elsewhere (Canva…), one for the phone
 *   and one for the computer, shown whole and linking somewhere.
 *
 * The look of an "editavel" banner lives in one JSON column
 * (`banners.style`), parsed here with defaults so a missing or partly
 * filled value always renders the approved art.
 */

export const BANNER_KINDS = ["editavel", "pronto"] as const;
export type BannerKind = (typeof BANNER_KINDS)[number];

type FontDef = {
  label: string;
  /** CSS font-family value. */
  family: string;
  /** Google Fonts css2 `family=` value; null = bundled with the site. */
  google: string | null;
  /** Heaviest weight the font has, for headlines. */
  heavy: number;
};

export const BANNER_FONTS = {
  saira: { label: "Saira (títulos do site)", family: "var(--font-saira), sans-serif", google: null, heavy: 900 },
  michroma: { label: "Michroma (larga, do site)", family: "var(--font-michroma), sans-serif", google: null, heavy: 400 },
  archivo: { label: "Archivo (texto do site)", family: "var(--font-archivo), sans-serif", google: null, heavy: 900 },
  bebas: { label: "Bebas Neue", family: "'Bebas Neue', sans-serif", google: "Bebas+Neue", heavy: 400 },
  anton: { label: "Anton", family: "'Anton', sans-serif", google: "Anton", heavy: 400 },
  oswald: { label: "Oswald", family: "'Oswald', sans-serif", google: "Oswald:wght@400;600;700", heavy: 700 },
  teko: { label: "Teko", family: "'Teko', sans-serif", google: "Teko:wght@400;600;700", heavy: 700 },
  russo: { label: "Russo One", family: "'Russo One', sans-serif", google: "Russo+One", heavy: 400 },
  montserrat: { label: "Montserrat", family: "'Montserrat', sans-serif", google: "Montserrat:wght@400;600;800;900", heavy: 900 },
  poppins: { label: "Poppins", family: "'Poppins', sans-serif", google: "Poppins:wght@400;600;800;900", heavy: 900 },
  inter: { label: "Inter", family: "'Inter', sans-serif", google: "Inter:wght@400;600;800;900", heavy: 900 },
  playfair: { label: "Playfair Display (elegante)", family: "'Playfair Display', serif", google: "Playfair+Display:wght@400;700;900", heavy: 900 },
  cinzel: { label: "Cinzel (realeza)", family: "'Cinzel', serif", google: "Cinzel:wght@400;700;900", heavy: 900 },
  bodoni: { label: "Bodoni Moda (moda)", family: "'Bodoni Moda', serif", google: "Bodoni+Moda:wght@400;700;900", heavy: 900 },
} satisfies Record<string, FontDef>;

export type BannerFontKey = keyof typeof BANNER_FONTS;
const FONT_KEYS = Object.keys(BANNER_FONTS) as [BannerFontKey, ...BannerFontKey[]];

export const HEADLINE_SIZES = {
  p: { label: "Pequeno", mobile: 34, desktop: 60 },
  m: { label: "Médio", mobile: 40, desktop: 72 },
  g: { label: "Grande", mobile: 46, desktop: 84 },
  gg: { label: "Gigante", mobile: 54, desktop: 100 },
} as const;
export type HeadlineSize = keyof typeof HEADLINE_SIZES;

const color = (fallback: string) =>
  z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .catch(fallback);

/** Defaults = the approved art, in GC Concept black and white (nov/2026).
 * Every field falls back on its own. */
export const bannerStyleSchema = z.object({
  headlineFont: z.enum(FONT_KEYS).catch("saira"),
  eyebrowFont: z.enum(FONT_KEYS).catch("michroma"),
  bodyFont: z.enum(FONT_KEYS).catch("archivo"),
  buttonFont: z.enum(FONT_KEYS).catch("saira"),
  headlineSize: z.enum(["p", "m", "g", "gg"]).catch("g"),
  uppercase: z.boolean().catch(true),
  bgColor: color("#0A0A0A"),
  textColor: color("#FFFFFF"),
  highlightColor: color("#FFFFFF"),
  eyebrowColor: color("#FFFFFF"),
  subtitleColor: color("#D4D4D4"),
  buttonColor: color("#FFFFFF"),
  buttonTextColor: color("#0A0A0A"),
  /** On (default): text, highlight, line, subtitle and button colours are
   * worked out from the background so they always read — the store only
   * edits the texts. Off: the colours picked one by one are used. */
  autoColors: z.boolean().catch(true),
  /** 0–80: how much the photo is darkened. */
  overlay: z.number().int().min(0).max(80).catch(0),
  /** Vertical focus of the photo, 0 (top) – 100 (bottom). */
  focusMobile: z.number().int().min(0).max(100).catch(18),
  focusDesktop: z.number().int().min(0).max(100).catch(50),
  /** Computer: photo on the right ("split") or across the whole banner. */
  desktopLayout: z.enum(["split", "full"]).catch("split"),
  /** The first slide's `showTexts` (the extra slides keep their own in
   * extra_images); here so it needs no column of its own. */
  showTexts: z.boolean().catch(true),
});

export type BannerStyle = z.infer<typeof bannerStyleSchema>;

/** True for a background where dark text reads better than white
 * (WCAG relative luminance above the black/white midpoint). */
export function isLightColor(hex: string): boolean {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.179;
}

export type BannerColors = Pick<
  BannerStyle,
  | "bgColor"
  | "textColor"
  | "highlightColor"
  | "eyebrowColor"
  | "subtitleColor"
  | "buttonColor"
  | "buttonTextColor"
> & { light: boolean };

/** The colours the banner is drawn with: automatic from the background,
 * or the ones picked in the panel when automatic is off. */
export function resolveBannerColors(style: BannerStyle): BannerColors {
  const light = isLightColor(style.bgColor);
  if (!style.autoColors) {
    return {
      light,
      bgColor: style.bgColor,
      textColor: style.textColor,
      highlightColor: style.highlightColor,
      eyebrowColor: style.eyebrowColor,
      subtitleColor: style.subtitleColor,
      buttonColor: style.buttonColor,
      buttonTextColor: style.buttonTextColor,
    };
  }
  return light
    ? {
        light,
        bgColor: style.bgColor,
        textColor: "#0A0A0A",
        highlightColor: "#0A0A0A",
        eyebrowColor: "#0A0A0A",
        subtitleColor: "#3F3F3F",
        buttonColor: "#0A0A0A",
        buttonTextColor: "#FFFFFF",
      }
    : {
        light,
        bgColor: style.bgColor,
        textColor: "#FFFFFF",
        highlightColor: "#FFFFFF",
        eyebrowColor: "#FFFFFF",
        subtitleColor: "#D4D4D4",
        buttonColor: "#FFFFFF",
        buttonTextColor: "#0A0A0A",
      };
}

export const DEFAULT_BANNER_STYLE: BannerStyle = bannerStyleSchema.parse({});

export function parseBannerStyle(raw: string | null | undefined): BannerStyle {
  if (!raw) return DEFAULT_BANNER_STYLE;
  try {
    const value: unknown = JSON.parse(raw);
    return bannerStyleSchema.parse(value && typeof value === "object" ? value : {});
  } catch {
    return DEFAULT_BANNER_STYLE;
  }
}

/** Everything the banner component needs, from a row or from the form. */
export type HeroBannerData = {
  id: string;
  kind: BannerKind;
  eyebrow: string;
  eyebrowHighlight: string;
  headline: string;
  highlight: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  showWhatsapp: boolean;
  whatsappLabel: string;
  badge: string;
  /** Background photo ("editavel") or the computer image ("pronto"). */
  imageUrl: string | null;
  /** Phone image; null uses imageUrl. */
  mobileImageUrl: string | null;
  /** More slides ("editavel"): each one a photo with its own texts,
   * taking turns with the first (the fields above). */
  extraSlides: BannerSlide[];
  style: BannerStyle;
};

/** One photo of an editable banner with the texts shown over it. */
export type BannerSlide = {
  image: string | null;
  /** Phone version of the photo; null uses `image`. */
  mobileImage: string | null;
  /** Off: the photo is a finished art, shown whole and linking to
   * `ctaHref`, with no texts, buttons or badge. The texts stay saved, so
   * switching it back on brings them back. */
  showTexts: boolean;
  eyebrow: string;
  eyebrowHighlight: string;
  headline: string;
  highlight: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
};

/** A slide's texts and link, without its photos. */
export type BannerTexts = Omit<BannerSlide, "image" | "mobileImage" | "showTexts">;

/** Most slides one banner holds, the first one included. */
export const MAX_BANNER_SLIDES = 8;

const slideText = (max: number) => z.string().trim().max(max).catch("");

export const bannerSlideSchema = z.object({
  image: z.string().trim().max(500).nullable().catch(null),
  mobileImage: z.string().trim().max(500).nullable().catch(null),
  showTexts: z.boolean().catch(true),
  eyebrow: slideText(120),
  eyebrowHighlight: slideText(40),
  headline: slideText(120),
  highlight: slideText(60),
  subtitle: slideText(400),
  ctaLabel: slideText(60),
  ctaHref: slideText(300),
});

/** The first slide, from a banner's own fields. */
export function mainSlide(banner: HeroBannerData): BannerSlide {
  return {
    image: banner.imageUrl ?? banner.mobileImageUrl,
    mobileImage: banner.mobileImageUrl,
    showTexts: banner.style.showTexts,
    eyebrow: banner.eyebrow,
    eyebrowHighlight: banner.eyebrowHighlight,
    headline: banner.headline,
    highlight: banner.highlight,
    subtitle: banner.subtitle,
    ctaLabel: banner.ctaLabel,
    ctaHref: banner.ctaHref,
  };
}

/**
 * banners.extra_images → the extra slides. Each entry is a slide object;
 * a bare URL (the first version, photos only) becomes a slide with the
 * first slide's texts.
 */
export function parseExtraSlides(
  raw: string | null | undefined,
  first: BannerTexts,
): BannerSlide[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value
    .map((entry): BannerSlide | null => {
      if (typeof entry === "string") {
        return entry ? { ...first, image: entry, mobileImage: null, showTexts: true } : null;
      }
      const parsed = bannerSlideSchema.safeParse(entry);
      return parsed.success ? parsed.data : null;
    })
    .filter((slide): slide is BannerSlide => slide !== null);
}

/** Every image URL in banners.extra_images, whatever its version. */
export function extraSlideImages(raw: string | null | undefined): string[] {
  const empty = {
    eyebrow: "",
    eyebrowHighlight: "",
    headline: "",
    highlight: "",
    subtitle: "",
    ctaLabel: "",
    ctaHref: "",
  };
  return parseExtraSlides(raw, empty)
    .flatMap((slide) => [slide.image, slide.mobileImage])
    .filter((url): url is string => !!url);
}

/** The approved art's copy, used for a new banner. */
export const DEFAULT_BANNER_TEXTS = {
  eyebrow: "VISTA-SE COMO UM",
  eyebrowHighlight: "REI",
  headline: "Peças importadas a partir de",
  highlight: "R$ 64,90",
  subtitle:
    "Peruanas, polos, sarjas e bermudas das marcas que você usa. Parcele em 3x sem juros ou feche direto pelo WhatsApp.",
  ctaLabel: "COMPRAR AGORA",
  ctaHref: "/colecao",
  whatsappLabel: "Comprar pelo WhatsApp",
  badge: "Frete grátis acima de R$ 399",
} as const;

/** Google Fonts stylesheet for the fonts these banners use, or null. */
export function googleFontsHref(styles: BannerStyle[]): string | null {
  const families = new Set<string>();
  for (const style of styles) {
    for (const key of [style.headlineFont, style.eyebrowFont, style.bodyFont, style.buttonFont]) {
      const google = BANNER_FONTS[key].google;
      if (google) families.add(google);
    }
  }
  if (families.size === 0) return null;
  const query = [...families].sort().map((family) => `family=${family}`).join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}
