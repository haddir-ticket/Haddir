"use client";

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { invalidateResource } from "@/lib/use-resource";

/** Tables whose changes should refresh the screens that read them. */
const TABLE_RESOURCES: Record<string, string[]> = {
  bookings: ["admin-bookings", "admin-events", "notifications", "tickets"],
  tickets: ["tickets", "notifications", "admin-bookings"],
  notifications: ["notifications", "admin-bookings"],
  events: ["admin-events", "notifications", "event-page"],
};

/** The token lives 15 minutes; renew a minute early. */
const TOKEN_REFRESH_MS = 14 * 60 * 1000;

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

async function fetchRealtimeToken(): Promise<string | null> {
  try {
    const response = await fetch("/api/realtime-token", { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json().catch(() => null);
    return payload && typeof payload.token === "string" ? payload.token : null;
  } catch {
    return null;
  }
}

/**
 * Live updates over the Supabase socket. Every change invalidates the cached
 * resource for that table, so mounted screens refetch once, together.
 *
 * The socket carries a short-lived token for the signed-in user, because
 * postgres_changes only delivers rows the client is allowed to select. Without
 * that token (or without the RLS policies) nothing arrives and the slow poll in
 * useResource is the fallback.
 *
 * The token lasts fifteen minutes, so it is renewed a minute before it expires:
 * a tab left open all evening used to go quiet without saying so.
 */
export function subscribeToDataChanges(onStatus?: (status: string) => void): () => void {
  const supabase = browserClient();
  if (!supabase) return () => {};

  let channel: RealtimeChannel | null = null;
  let cancelled = false;
  let refreshTimer: number | undefined;
  let stopRenewing: (() => void) | undefined;

  void (async () => {
    const token = await fetchRealtimeToken();
    if (cancelled) return;
    if (!token) {
      onStatus?.("poll-only");
      return;
    }
    supabase.realtime.setAuth(token);

    const next = supabase.channel("haddir-data");
    for (const table of Object.keys(TABLE_RESOURCES)) {
      next.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        invalidateResource(TABLE_RESOURCES[table]);
      });
    }
    channel = next;
    next.subscribe((status) => onStatus?.(status));

    const renew = async () => {
      const fresh = await fetchRealtimeToken();
      if (!cancelled && fresh) supabase.realtime.setAuth(fresh);
    };
    refreshTimer = window.setInterval(() => { void renew(); }, TOKEN_REFRESH_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void renew(); };
    document.addEventListener("visibilitychange", onVisible);
    stopRenewing = () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (refreshTimer) window.clearInterval(refreshTimer);
      refreshTimer = undefined;
    };
  })();

  return () => {
    cancelled = true;
    stopRenewing?.();
    if (channel) void supabase.removeChannel(channel);
    channel = null;
  };
}
