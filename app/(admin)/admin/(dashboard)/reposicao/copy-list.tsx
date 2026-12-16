"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Copies the shopping list, ready to paste in a message to the supplier. */
export function CopyList({ text }: { text: string }) {
  return (
    <Button
      type="button"
      size="lg"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast.success("Lista copiada. É só colar na mensagem.");
        } catch {
          toast.error("Não foi possível copiar a lista.");
        }
      }}
    >
      <Copy className="size-4" aria-hidden="true" /> Copiar lista
    </Button>
  );
}
