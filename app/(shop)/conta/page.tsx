import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";

/**
 * A loja não tem mais conta de cliente (dez/2026): compra-se só com os
 * dados digitados no checkout. O endereço continua respondendo para os
 * links antigos — o admin com sessão aberta cai no painel, o resto na home.
 */
export default async function AccountPage() {
  const user = await getCurrentUser();
  redirect(user?.role === "admin" ? "/admin" : "/");
}
