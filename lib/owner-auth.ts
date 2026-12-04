import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export async function ownerAuth() {
  const store = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const ownerId = process.env.SUPABASE_OWNER_USER_ID;
  if (!url || !key || !ownerId) return null;

  return {
    ownerId,
    client: createServerClient(url, key, {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (updates) => {
          for (const { name, value, options } of updates) {
            store.set(name, value, { ...options, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
          }
        },
      },
    }),
  };
}

export async function ownerAccess() {
  const auth = await ownerAuth();
  if (!auth) return 503;
  const { data: { user } } = await auth.client.auth.getUser();
  if (!user) return 401;
  return user.id === auth.ownerId ? 200 : 403;
}
