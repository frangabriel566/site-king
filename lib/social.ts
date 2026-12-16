const BASE = {
  instagram: "https://instagram.com/",
  tiktok: "https://tiktok.com/@",
  youtube: "https://youtube.com/@",
} as const;

/**
 * O link da rede a partir do que a loja digitou em Configurações: "@loja",
 * "loja" ou o endereço inteiro. TikTok e YouTube só abrem o perfil com o
 * "@" no endereço — sem ele o ícone levava a uma página inexistente.
 */
export function socialUrl(network: keyof typeof BASE, value: string | null | undefined): string | null {
  const typed = value?.trim();
  if (!typed) return null;
  if (/^https?:\/\//i.test(typed)) return typed;
  const site = new RegExp(`^(?:www\\.)?${network}\\.com/`, "i");
  if (site.test(typed)) return `https://${typed}`;
  const handle = typed.replace(/^@+/, "").replace(/\/+$/, "");
  return handle ? BASE[network] + handle : null;
}
