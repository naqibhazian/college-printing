import { ownerSession } from "@/lib/owner-auth";

export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const session = await ownerSession();
  if (session.status !== 200) {
    return Response.json({ error: "Akses token tidak tersedia." }, { status: session.status, headers });
  }
  return Response.json({ accessToken: session.accessToken }, { headers });
}
