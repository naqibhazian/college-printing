import { ownerAccess } from "@/lib/owner-auth";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  const access = await ownerAccess();
  const headers = { "Cache-Control": "private, no-store" };
  if (access !== 200) {
    return Response.json({ error: "Akses dashboard tidak tersedia." }, { status: access, headers });
  }

  const { data, error } = await getSupabaseAdmin()
    .from("orders")
    .select("id, status, created_at")
    .order("created_at", { ascending: false });
  if (error) return Response.json({ error: "Tempahan gagal dimuatkan." }, { status: 500, headers });
  return Response.json({ orders: data }, { headers });
}
