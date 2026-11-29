"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { saveBlackSettingsAction } from "@/lib/actions/home";

/**
 * Painel → Página inicial → "Black da GC". The switch saves on its own (one
 * tap turns the shelf on or off on the site); the title has its own button.
 * Which products appear is picked per product: Produtos → editar →
 * "Black da GC".
 */
export function BlackSettingsCard({
  enabled: initialEnabled,
  title: initialTitle,
  defaultTitle,
  productCount,
}: {
  enabled: boolean;
  title: string;
  defaultTitle: string;
  productCount: number;
}) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [title, setTitle] = useState(initialTitle === defaultTitle ? "" : initialTitle);
  const [pending, startTransition] = useTransition();

  function save(nextEnabled: boolean, nextTitle: string) {
    startTransition(async () => {
      const result = await saveBlackSettingsAction({ enabled: nextEnabled, title: nextTitle });
      if (result.status === "success") {
        toast.success(result.message ?? "Salvo.");
      } else {
        // Back to what is actually saved.
        setEnabled(initialEnabled);
        toast.error(result.message ?? "Não foi possível salvar.");
      }
    });
  }

  return (
    <section className="mb-10 max-w-2xl rounded-lg border border-line bg-bg p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-fg">Black da GC</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Vitrine na página inicial, entre <strong>Novidades</strong> e{" "}
            <strong>Mais vendidos</strong>. Ative e desative quando quiser.
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Label htmlFor="black-enabled" className="text-sm">
            {enabled ? "Ativada" : "Desativada"}
          </Label>
          <Switch
            id="black-enabled"
            checked={enabled}
            disabled={pending}
            onCheckedChange={(checked) => {
              setEnabled(checked);
              save(checked, title);
            }}
          />
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <Label htmlFor="black-title">Título da vitrine</Label>
        <div className="flex gap-2">
          <Input
            id="black-title"
            value={title}
            maxLength={60}
            placeholder={defaultTitle}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Button type="button" variant="outline" disabled={pending} onClick={() => save(enabled, title)}>
            Salvar
          </Button>
        </div>
        <p className="text-xs text-ink-muted">Vazio usa &quot;{defaultTitle}&quot;.</p>
      </div>

      <p className="mt-4 text-sm text-ink-muted">
        {productCount > 0 ? (
          <>
            {productCount} {productCount === 1 ? "produto marcado" : "produtos marcados"}.{" "}
          </>
        ) : (
          <>Nenhum produto marcado ainda — a vitrine só aparece com produtos. </>
        )}
        Para escolher, edite o produto e marque <strong>Black da GC</strong> em vitrines.{" "}
        <Link href="/admin/produtos?secao=black" className="underline">
          Ver produtos da Black
        </Link>
      </p>
    </section>
  );
}
