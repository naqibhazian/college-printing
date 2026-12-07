import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Creates a browser Supabase client authenticated via a server-issued access token for Realtime. */
export function createRealtimeClient(
  getAccessToken: () => Promise<string | null>,
): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  return createClient(url, key, {
    accessToken: getAccessToken,
  });
}
