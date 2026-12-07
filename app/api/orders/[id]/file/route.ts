import { STORAGE_BUCKET } from "@/lib/file-validation";
import { ownerAccess } from "@/lib/owner-auth";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  const access = await ownerAccess();
  if (access !== 200) {
    return Response.json({ error: "Akses muat turun tidak tersedia." }, { status: access, headers });
  }

  const { id } = await params;
  const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
  if (!validId) {
    return Response.json({ error: "ID tempahan tidak sah." }, { status: 400, headers });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return Response.json({ error: "Supabase belum dikonfigurasi." }, { status: 503, headers });
  }

  const { data: order, error: readError } = await db
    .from("orders")
    .select("file_path, file_name")
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    return Response.json({ error: "Maklumat fail gagal dimuatkan." }, { status: 500, headers });
  }
  if (!order) {
    return Response.json({ error: "Tempahan tidak dijumpai." }, { status: 404, headers });
  }
  if (!order.file_path) {
    return Response.json({ error: "Fail tiada atau telah dipadam." }, { status: 404, headers });
  }

  const { data, error } = await db.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(order.file_path, 60, {
      download: order.file_name || true,
    });

  if (error || !data?.signedUrl) {
    return Response.json({ error: "Pautan muat turun gagal dijana." }, { status: 500, headers });
  }

  return Response.json({ url: data.signedUrl, fileName: order.file_name }, { headers });
}
