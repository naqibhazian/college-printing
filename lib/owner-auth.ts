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

export async function ownerSession(): Promise<
  | { status: 200; accessToken: string | null }
  | { status: 401 | 403 | 503 }
> {
  const auth = await ownerAuth();
  if (!auth) return { status: 503 };
  const { data: { user } } = await auth.client.auth.getUser();
  if (!user) return { status: 401 };
  if (user.id !== auth.ownerId) return { status: 403 };
  const { data: { session } } = await auth.client.auth.getSession();
  return { status: 200, accessToken: session?.access_token ?? null };
}

export async function ownerAccess() {
  const result = await ownerSession();
  return result.status;
}
