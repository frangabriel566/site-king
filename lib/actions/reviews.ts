"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/auth/guards";
import { getDb, schema } from "@/lib/db";

const { reviews } = schema;

export async function deleteReviewAdminAction(
  reviewId: string,
  slug: string,
): Promise<{ ok: boolean; message?: string }> {
  await requireAdmin();
  await getDb().delete(reviews).where(eq(reviews.id, reviewId));

  revalidatePath("/admin/avaliacoes");
  revalidatePath(`/produto/${slug}`);
  return { ok: true };
}
