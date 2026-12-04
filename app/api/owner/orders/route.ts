import { ownerAccess } from "@/lib/owner-auth";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  const access = await ownerAccess();
  const headers = { "Cache-Control": "private, no-store" };
  if (access !== 200) {
    return Response.json({ error: "Akses dashboard tidak tersedia." }, { status: access, headers });
  }

  const db = getSupabaseAdmin();
  if (!db) return Response.json({ error: "Supabase belum dikonfigurasi." }, { status: 503, headers });

  const { data, error } = await db
    .from("orders")
    .select("id, kod, nama, status, created_at")
    .order("created_at", { ascending: true });
  if (error) return Response.json({ error: "Tempahan gagal dimuatkan." }, { status: 500, headers });
  return Response.json({ orders: data }, { headers });
}
