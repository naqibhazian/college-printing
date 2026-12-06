import type { SupabaseClient } from "@supabase/supabase-js";

/** Verifies whether the shop is currently open (row `id = 1` in `shop`). */
export async function checkShopOpen(db: SupabaseClient): Promise<
  | { ok: true }
  | { ok: false; status: 403 | 500; error: string }
> {
  const { data: shop, error } = await db
    .from("shop")
    .select("open")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, error: "Gagal menyemak status kedai." };
  }
  if (!shop?.open) {
    return {
      ok: false,
      status: 403,
      error: "Kedai sedang tutup buat masa ini. Sila cuba lagi apabila kedai dibuka.",
    };
  }
  return { ok: true };
}
