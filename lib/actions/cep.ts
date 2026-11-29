"use server";

import { cepLookupSchema } from "@/lib/validations/checkout";
import { lookupCep } from "@/lib/cep-providers";

export type CepResult =
  | { ok: true; street: string; district: string; city: string; state: string }
  | { ok: false; message: string };

export async function lookupCepAction(cep: string): Promise<CepResult> {
  const parsed = cepLookupSchema.safeParse({ cep });
  if (!parsed.success) {
    return { ok: false, message: "CEP inválido." };
  }

  const result = await lookupCep(parsed.data.cep);
  if (result.status === "found") {
    return { ok: true, ...result.address };
  }
  if (result.status === "not_found") {
    return { ok: false, message: "CEP não encontrado. Confira os números." };
  }
  return {
    ok: false,
    message: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente.",
  };
}
