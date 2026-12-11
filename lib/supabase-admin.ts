import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The server-side Supabase client: the service-role key, which bypasses
 * row-level security. Every route that uses it has already checked the session
 * and the role, so the bypass is deliberate and scoped to that route. It lives
 * here so there is one answer to "where can the service key be used", and one
 * place to change the client options.
 */
export function createAdminClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** The admin client, or null when the environment is missing the url or the key. */
export function adminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createAdminClient(url, key);
}

/** The same client for callers that treat missing configuration as an error. */
export function requireAdminClient(): SupabaseClient {
  const client = adminClient();
  if (!client) throw new Error("Missing server-side Supabase configuration.");
  return client;
}
