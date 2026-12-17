import { SIMPLE_VARIANT_SIZE, isColorlessVariant, isSimpleVariant } from "@/lib/constants";

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

// Installments, Pix price and free shipping are store settings now — see
// lib/shop-config.ts.

/** O relógio da loja (UTC-3, sem horário de verão). O Worker da Cloudflare
 * roda em UTC: sem isto os pedidos apareciam 3 horas adiantados. */
const STORE_TIME_ZONE = "America/Fortaleza";

export function formatDate(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  // Só o dia ("1990-05-20", um aniversário) não tem fuso: é aquele dia.
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: dateOnly ? "UTC" : STORE_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: STORE_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

// Combining diacritical marks (U+0300..U+036F), built from char codes to
// avoid embedding literal combining characters in source.
const DIACRITICS_PATTERN = new RegExp(
  "[\\u0300-\\u036f]",
  "g",
);

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(DIACRITICS_PATTERN, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatPhone(value: string): string {
  const all = value.replace(/\D/g, "");
  // O preenchimento automático do celular costuma trazer o +55 do contato:
  // cortado em 11 dígitos, virava "(55) 86999-9999", um número errado que
  // passa na validação.
  const national = all.length >= 12 && all.startsWith("55") ? all.slice(2) : all;
  const digits = national.slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** "Cor · Tamanho" for display — null for a "produto sem variações" item
 *  (stored under the sentinel color/size from lib/constants), since there's
 *  nothing meaningful to show the shopper for those, and the size alone for
 *  a product sold in one colourway, whose rows all carry the sentinel
 *  color. */
export function formatVariantLabel(
  color: string | null | undefined,
  size: string | null | undefined,
): string | null {
  if (isSimpleVariant(color ?? "", size ?? "")) return null;
  // Tamanho único (bonés etc.): só a cor diz algo ao cliente.
  const shownSize = size === SIMPLE_VARIANT_SIZE ? "" : size;
  if (isColorlessVariant(color ?? "")) return shownSize || null;
  if (!color) return shownSize || null;
  if (!shownSize) return color;
  return `${color} · ${shownSize}`;
}

export function formatCep(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** Lowercase words that sit between names and are never the surname. */
const NAME_PARTICLES = new Set(["da", "das", "de", "do", "dos", "e"]);

/**
 * "Carlos Eduardo Mendes" -> "Carlos M.": first name plus the initial of
 * the last surname ("da", "de", "dos"… skipped), however the name was
 * typed. Used wherever a customer is credited in public — feedbacks and
 * product reviews — so a full legal name is never published.
 */
export function formatCustomerName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  const surname = parts
    .slice(1)
    .filter((part) => !NAME_PARTICLES.has(part.toLowerCase()))
    .at(-1);
  return surname ? `${first} ${surname.charAt(0).toUpperCase()}.` : first;
}

const UF_BY_NAME: Record<string, string> = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE",
  "distrito federal": "DF", "espirito santo": "ES", goias: "GO", maranhao: "MA",
  "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA",
  paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI", "rio de janeiro": "RJ",
  "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR",
  "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
};

/** "Piauí" -> "PI": o preenchimento automático traz o nome por extenso, e o
 *  checkout só aceita a sigla. O que não for um estado volta em maiúsculas. */
export function formatUf(value: string): string {
  const key = value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return UF_BY_NAME[key] ?? value.toUpperCase();
}
