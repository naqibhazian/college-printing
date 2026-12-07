import { ownerOrderColumns } from "@/lib/order-status";
import { ownerSession } from "@/lib/owner-auth";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function GET() {
  const session = await ownerSession();
  const headers = { "Cache-Control": "private, no-store" };
  if (session.status !== 200) {
    return Response.json({ error: "Akses dashboard tidak tersedia." }, { status: session.status, headers });
  }

  const db = getSupabaseAdmin();
  if (!db) return Response.json({ error: "Supabase belum dikonfigurasi." }, { status: 503, headers });

  const [queue, shop] = await Promise.all([
    db.from("orders").select(ownerOrderColumns).order("created_at", { ascending: true }).order("id"),
    db.from("shop").select("open").eq("id", 1).maybeSingle(),
  ]);
  if (queue.error) return Response.json({ error: "Tempahan gagal dimuatkan." }, { status: 500, headers });
  return Response.json(
    {
      orders: queue.data,
      shopOpen: shop.data?.open ?? null,
      realtimeToken: session.accessToken,
    },
    { headers },
  );
}
