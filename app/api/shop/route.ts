import { ownerAccess } from "@/lib/owner-auth";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function PATCH(request: Request) {
  const access = await ownerAccess();
  if (access !== 200) {
    return Response.json({ error: "Akses kemas kini tidak tersedia." }, { status: access });
  }

  const body = await request.json().catch(() => null);
  const open: unknown = body?.open;
  if (typeof open !== "boolean") {
    return Response.json({ error: "Nilai status kedai tidak sah." }, { status: 400 });
  }

  const db = getSupabaseAdmin();
  if (!db) {
    return Response.json({ error: "Supabase belum dikonfigurasi." }, { status: 503 });
  }

  const { data, error } = await db
    .from("shop")
    .update({ open })
    .eq("id", 1)
    .select("open")
    .maybeSingle();

  if (error || !data) {
    return Response.json({ error: "Status kedai gagal dikemas kini." }, { status: 500 });
  }

  return Response.json({ shopOpen: data.open });
}
