import { STORAGE_BUCKET } from "@/lib/file-validation";
import { ownerAccess } from "@/lib/owner-auth";
import { isOrderStatus, nextOrderStatus, ownerOrderColumns, type OrderChange } from "@/lib/order-status";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await ownerAccess();
  if (access !== 200) return Response.json({ error: "Akses kemas kini tidak tersedia." }, { status: access });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const status: unknown = body?.status;
  const paid: unknown = body?.paid;
  const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
  const change: OrderChange | null =
    isOrderStatus(status) && paid === undefined ? { status } :
    typeof paid === "boolean" && status === undefined ? { paid } : null;
  if (!validId || !change) {
    return Response.json({ error: "ID atau perubahan tempahan tidak sah." }, { status: 400 });
  }

  const db = getSupabaseAdmin();
  if (!db) return Response.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  const { data: order, error: readError } = await db.from("orders").select(ownerOrderColumns).eq("id", id).maybeSingle();
  if (readError) return Response.json({ error: "Tempahan gagal dimuatkan." }, { status: 500 });
  if (!order) return Response.json({ error: "Tempahan tidak dijumpai." }, { status: 404 });

  if ("status" in change) {
    if (order.status === change.status) return Response.json({ order });

    if (!isOrderStatus(order.status) || nextOrderStatus[order.status]?.status !== change.status) {
      return Response.json({ error: "Peralihan status tidak sah." }, { status: 409 });
    }
  } else {
    if (order.paid === change.paid) return Response.json({ order });

    if (!change.paid && order.status === "selesai") {
      return Response.json(
        { error: "Bayaran order yang sudah selesai tidak boleh dibatalkan." },
        { status: 409 },
      );
    }
  }

  const updates =
    "status" in change && change.status === "selesai"
      ? { status: change.status, file_path: null }
      : change;

  const write = db.from("orders").update(updates).eq("id", id);

  if ("status" in change) {
    write.eq("status", order.status);
  } else {
    write.eq("paid", order.paid);
    if (!change.paid) write.eq("status", order.status);
  }

  const { data: updated, error } = await write
    .select(ownerOrderColumns)
    .maybeSingle();
  if (error) return Response.json({ error: "Status gagal dikemas kini." }, { status: 500 });
  if (!updated) {
    return Response.json({ error: "Status telah berubah. Muat semula dashboard." }, { status: 409 });
  }

  if ("status" in change && change.status === "selesai" && order.file_path) {
    const { error: removeError } = await db.storage
      .from(STORAGE_BUCKET)
      .remove([order.file_path]);
    if (removeError) {
      console.error("Gagal memadam fail dari storan:", removeError.message);
    }
  }

  return Response.json({ order: updated });
}
