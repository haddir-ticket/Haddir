"use client";
import { useEffect, useRef } from "react";

// Re-runs a refresh callback on an interval while the page is visible, and once
// when the tab comes back into view or the window regains focus.
export function useLiveRefresh(refresh: () => void | Promise<void>, intervalMs = 12000) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    let busy = false;
    const run = () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      Promise.resolve()
        .then(() => latest.current())
        .catch(() => {})
        .finally(() => { busy = false; });
    };
    const timer = window.setInterval(run, intervalMs);
    const onVisible = () => { if (document.visibilityState === "visible") run(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [intervalMs]);
}
