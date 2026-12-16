import { Star } from "lucide-react";
import { formatDate, formatCustomerName } from "@/lib/format";
import type { Review } from "@/lib/data/reviews";

/**
 * As avaliações já deixadas por clientes. Só leitura: avaliar exigia uma
 * conta, e a loja não tem mais conta de cliente — o formulário só levava a
 * "entre na sua conta". Sem nenhuma avaliação a seção não aparece.
 */
export function ProductReviews({
  reviews,
  average,
  count,
}: {
  reviews: Review[];
  average: number;
  count: number;
}) {
  if (count === 0) return null;

  return (
    <section id="avaliacoes" className="scroll-mt-24">
      <h2 className="mb-4 text-lg font-bold text-fg">Avaliações</h2>
      <div className="flex flex-col gap-6 rounded-lg border border-line bg-surface p-6">
        <div className="flex items-center gap-3">
          <StarRow value={average} />
          <p className="text-sm text-muted-foreground">
            {average.toFixed(1).replace(".", ",")} · {count} {count === 1 ? "avaliação" : "avaliações"}
          </p>
        </div>

        {reviews.length > 0 && (
          <ul className="flex flex-col gap-4 border-t border-line pt-6">
            {reviews.map((review) => (
              <li key={review.id} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRow value={review.rating} size="sm" />
                  <span className="text-sm font-medium text-fg">
                    {review.customer ? formatCustomerName(review.customer.name) : "Cliente"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(review.created_at)}
                  </span>
                </div>
                {review.comment && <p className="text-sm text-fg">{review.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function StarRow({ value, size = "md" }: { value: number; size?: "sm" | "md" }) {
  const cls = size === "sm" ? "size-4" : "size-5";
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          className={`${cls} ${i < Math.round(value) ? "fill-gold text-gold" : "text-line"}`}
          strokeWidth={1.5}
        />
      ))}
    </div>
  );
}
