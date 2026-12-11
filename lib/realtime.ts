"use client";

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { invalidateResource } from "@/lib/use-resource";
import { BindingRegistry, changePayload, type LiveBinding } from "@/lib/live-bindings";

/**
 * Live updates over the Supabase socket, scoped to what each screen shows.
 *
 * A screen calls subscribeLive() with the tables it displays, a filter that
 * narrows the rows to that person, and the cache keys to refresh. The registry
 * merges equal asks, so two screens watching the same rows share one
 * subscription, and the socket is rebuilt only when the set changes and closed
 * when the last screen leaves.
 *
 * The socket carries a short-lived token for the signed-in user, because
 * postgres_changes only delivers rows the client is allowed to select. Without
 * that token nothing arrives and the slow poll in useResource is the fallback,
 * which is also what happens on screens that ask for nothing.
 */

/** The token lives 15 minutes; renew a minute early. */
const TOKEN_REFRESH_MS = 14 * 60 * 1000;
/** The server mints a 15-minute token; reuse it for 13 and never ask per screen. */
const TOKEN_REUSE_MS = 13 * 60 * 1000;
/** When the token route says no, wait a minute before asking again. */
const NO_TOKEN_RETRY_MS = 60 * 1000;

let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let refreshTimer: number | undefined;
let visibilityBound = false;
let generation = 0;
let statusListener: ((status: string) => void) | undefined;
const registry = new BindingRegistry();

function browserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

/** One token is reused across rebuilds; asking per mount would be five calls a screen. */
let cachedToken: { value: string; expiresAt: number } | null = null;
let retryAfter = 0;

async function fetchRealtimeToken(force = false): Promise<string | null> {
  if (!force && cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.value;
  if (!force && retryAfter > Date.now()) return null;
  try {
    const response = await fetch("/api/realtime-token", { cache: "no-store" });
    if (!response.ok) {
      // No token configured: remember that for a minute instead of asking on
      // every rebuild, and let the slow poll carry the screen meanwhile.
      retryAfter = Date.now() + NO_TOKEN_RETRY_MS;
      return null;
    }
    const payload = await response.json().catch(() => null);
    if (!payload || typeof payload.token !== "string") return null;
    cachedToken = { value: payload.token, expiresAt: Date.now() + TOKEN_REUSE_MS };
    return cachedToken.value;
  } catch {
    return null;
  }
}

function stopRenewing(): void {
  if (refreshTimer !== undefined) {
    window.clearInterval(refreshTimer);
    refreshTimer = undefined;
  }
}

function startRenewing(supabase: SupabaseClient): void {
  if (refreshTimer !== undefined) return;
  refreshTimer = window.setInterval(() => {
    void (async () => {
      const fresh = await fetchRealtimeToken(true);
      if (fresh && channel) supabase.realtime.setAuth(fresh);
    })();
  }, TOKEN_REFRESH_MS);
  if (visibilityBound) return;
  visibilityBound = true;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !channel) return;
    void (async () => {
      const fresh = await fetchRealtimeToken();
      if (fresh && channel) supabase.realtime.setAuth(fresh);
    })();
  });
}

/**
 * Rebuild the socket for the current set of bindings. Cheap enough to run on
 * every mount and unmount: it only happens when a screen appears or leaves.
 */
async function rebuild(): Promise<void> {
  const mine = ++generation;
  const previous = channel;
  channel = null;
  if (previous && client) void client.removeChannel(previous);

  if (!registry.size) {
    stopRenewing();
    return;
  }

  const supabase = browserClient();
  if (!supabase) return;

  const token = await fetchRealtimeToken();
  if (mine !== generation) return;
  if (!token) {
    statusListener?.("poll-only");
    return;
  }
  supabase.realtime.setAuth(token);

  const next = supabase.channel(`haddir-live-${mine}`);
  for (const entry of registry.entries()) {
    next.on("postgres_changes", changePayload(entry), () => {
      invalidateResource(entry.keys);
    });
  }
  channel = next;
  next.subscribe((status) => statusListener?.(status));
  startRenewing(supabase);
}

/**
 * Watch the tables this screen shows. Returns the cleanup to run on unmount.
 * Safe to call with an empty list, which watches nothing.
 */
export function subscribeLive(bindings: readonly LiveBinding[], onStatus?: (status: string) => void): () => void {
  if (onStatus) statusListener = onStatus;
  if (!bindings.length) return () => {};
  registry.add(bindings);
  void rebuild();

  let active = true;
  return () => {
    if (!active) return;
    active = false;
    registry.remove(bindings);
    void rebuild();
  };
}

/** Only for the check script and for tests: the set the socket is built from. */
export function liveSubscriptionSignature(): string {
  return registry.signature();
}
