"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createFirstPurchaseCouponAction } from "@/lib/actions/coupons";
import { FIRST_PURCHASE_DEFAULT_PERCENT } from "@/lib/coupons/first-purchase";

export function FirstPurchaseButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="lg"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            await createFirstPurchaseCouponAction();
            toast.success("Desconto de primeira compra ativado.");
          } catch {
            toast.error("Não foi possível ativar o desconto.");
          }
        })
      }
    >
      {pending ? "Ativando…" : `Ativar ${FIRST_PURCHASE_DEFAULT_PERCENT}%`}
    </Button>
  );
}
