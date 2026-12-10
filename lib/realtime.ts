"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { invalidateResource } from "@/lib/use-resource";

/** Tables whose changes should refresh the screens that read them. */
const TABLE_RESOURCES: Record<string, string[]> = {
  bookings: ["admin-bookings", "admin-events", "notifications", "tickets"],
  tickets: ["tickets", "notifications", "admin-bookings"],
  events: ["admin-events", "notifications"],
};

let client: SupabaseClient | null = null;

function browserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/**
 * Live updates over the Supabase socket. Every change invalidates the cached
 * resource for that table, so mounted screens refetch once, together.
 * The slow poll in useResource stays as the fallback when the socket is down
 * or when the database policy does not broadcast changes to this client.
 */
export function subscribeToDataChanges(onStatus?: (status: string) => void): () => void {
  const supabase = browserClient();
  if (!supabase) return () => {};
  const channel = supabase.channel("haddir-data");
  for (const table of Object.keys(TABLE_RESOURCES)) {
    channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
      invalidateResource(TABLE_RESOURCES[table]);
    });
  }
  channel.subscribe((status) => onStatus?.(status));
  return () => {
    void supabase.removeChannel(channel);
  };
}
