import { ownerAccess } from "@/lib/owner-auth";
import { isOrderStatus, nextOrderStatus } from "@/lib/order-status";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await ownerAccess();
  if (access !== 200) return Response.json({ error: "Akses kemas kini tidak tersedia." }, { status: access });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const status: unknown = body?.status;
  if (!id || id.length > 100 || !isOrderStatus(status)) {
    return Response.json({ error: "ID atau status tempahan tidak sah." }, { status: 400 });
  }

  const db = getSupabaseAdmin();
  if (!db) return Response.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  const { data: order, error: readError } = await db.from("orders").select("id, kod, nama, status, created_at").eq("id", id).maybeSingle();
  if (readError) return Response.json({ error: "Tempahan gagal dimuatkan." }, { status: 500 });
  if (!order) return Response.json({ error: "Tempahan tidak dijumpai." }, { status: 404 });

  if (order.status === status) return Response.json({ order });
  if (!isOrderStatus(order.status) || nextOrderStatus[order.status]?.status !== status) {
    return Response.json({ error: "Peralihan status tidak sah." }, { status: 409 });
  }

  const { data: updated, error } = await db
    .from("orders")
    .update({ status })
    .eq("id", id)
    .eq("status", order.status)
    .select("id, kod, nama, status, created_at")
    .maybeSingle();
  if (error) return Response.json({ error: "Status gagal dikemas kini." }, { status: 500 });
  if (!updated) {
    return Response.json({ error: "Status telah berubah. Muat semula dashboard." }, { status: 409 });
  }
  return Response.json({ order: updated });
}
