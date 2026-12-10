"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ResourceStatus = "loading" | "ready" | "error";

export type Resource<T> = {
  data: T | null;
  status: ResourceStatus;
  error: string | null;
  refreshing: boolean;
  reload: () => void;
};

/** Fired after a realtime change so every mounted screen refetches at once. */
export const DATA_CHANGED_EVENT = "haddir:data-changed";

const memoryCache = new Map<string, unknown>();

export function invalidateResource(keys: string | string[]): void {
  if (typeof window === "undefined") return;
  const list = Array.isArray(keys) ? keys : [keys];
  window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT, { detail: list }));
}

export function clearResourceCache(): void {
  memoryCache.clear();
}

type Options = {
  /** Skip fetching entirely, for example before the session resolves. */
  enabled?: boolean;
  /** Slow fallback poll, used only when realtime is unavailable. */
  pollMs?: number;
};

/**
 * One shared data pattern for every screen: cached first paint, a real loading
 * state, a real error state, and no discarding of an in-flight answer when a
 * refresh starts.
 */
export function useResource<T>(key: string, load: () => Promise<T>, options: Options = {}): Resource<T> {
  const { enabled = true, pollMs = 60000 } = options;
  const [data, setData] = useState<T | null>(() => (memoryCache.get(key) as T | undefined) ?? null);
  const [status, setStatus] = useState<ResourceStatus>(() => (memoryCache.has(key) ? "ready" : "loading"));
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const requestId = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const run = useCallback(async () => {
    const id = ++requestId.current;
    setRefreshing(true);
    try {
      const value = await loader.current();
      if (id !== requestId.current) return;
      memoryCache.set(key, value);
      setData(value);
      setStatus("ready");
      setError(null);
    } catch (cause) {
      if (id !== requestId.current) return;
      const message = cause instanceof Error && cause.message ? cause.message : "تعذّر تحميل البيانات";
      setError(message);
      setStatus((current) => (current === "ready" ? "ready" : "error"));
    } finally {
      if (id === requestId.current) setRefreshing(false);
    }
  }, [key]);

  useEffect(() => {
    if (!enabled) return;
    const cached = memoryCache.get(key);
    if (cached !== undefined) {
      setData(cached as T);
      setStatus("ready");
    } else {
      setData(null);
      setStatus("loading");
    }
    setError(null);
    void run();
  }, [key, enabled, run]);

  useEffect(() => {
    if (!enabled) return;
    const onChange = (event: Event) => {
      const keys = ((event as CustomEvent<string[]>).detail ?? []) as string[];
      if (!keys.length || keys.includes(key)) void run();
    };
    const onFocus = () => {
      if (document.visibilityState === "visible") void run();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    window.addEventListener("focus", onFocus);
    const timer = pollMs > 0 ? window.setInterval(onFocus, pollMs) : undefined;
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, onChange);
      window.removeEventListener("focus", onFocus);
      if (timer) window.clearInterval(timer);
    };
  }, [key, enabled, pollMs, run]);

  const reload = useCallback(() => {
    void run();
  }, [run]);

  return { data, status, error, refreshing, reload };
}
