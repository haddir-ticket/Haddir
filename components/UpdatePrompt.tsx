"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyUpdate, pageBuildId } from "@/lib/apply-update";
import { useDisplayMode } from "@/lib/display-mode";

const CHECK_EVERY_MS = 15 * 60 * 1000;
const SNOOZE_MS = 30 * 60 * 1000;

/**
 * Tells the person a newer build is on the server, and moves him onto it when he
 * taps. Three guards:
 *  - it only exists in the installed app. In a browser tab a plain reload picks
 *    up the new build, so a card asking him to update would be asking for
 *    nothing;
 *  - it never shows on a first visit (nothing controls the page yet, and the page
 *    build already equals the server build);
 *  - a dismissed prompt stays quiet for 30 minutes instead of nagging on every
 *    check;
 *  - ignoring it is safe: the worker waits, and the cache keeps the chunks of the
 *    build that is running, so the old shell keeps working until he taps.
 */
export default function UpdatePrompt() {
  const mode = useDisplayMode();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const snoozedUntil = useRef(0);
  const waiting = useRef<ServiceWorker | null>(null);
  const controlled = useRef(false);

  useEffect(() => {
    if (mode !== "installed") return;
    const build = pageBuildId();
    controlled.current = Boolean(typeof navigator !== "undefined" && navigator.serviceWorker?.controller);
    let cancelled = false;

    const show = () => {
      if (cancelled) return;
      if (Date.now() < snoozedUntil.current) return;
      setOpen(true);
    };

    const checkServer = async () => {
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok) return;
        const payload: unknown = await response.json();
        const server = payload && typeof payload === "object" ? (payload as { build?: unknown }).build : null;
        if (typeof server === "string" && build && server !== build) show();
      } catch {
        /* offline: try again on the next check */
      }
    };

    void checkServer();

    const onVisible = () => { if (document.visibilityState === "visible") void checkServer(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => { void checkServer(); }, CHECK_EVERY_MS);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration().then((registration) => {
        if (!registration || cancelled) return;
        if (registration.waiting && controlled.current) {
          waiting.current = registration.waiting;
          show();
        }
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "installed" && registration.waiting && controlled.current) {
              waiting.current = registration.waiting;
              show();
            }
          });
        });
        void registration.update().catch(() => undefined);
      });
    }

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [mode]);

  const later = useCallback(() => {
    snoozedUntil.current = Date.now() + SNOOZE_MS;
    setOpen(false);
  }, []);

  const update = useCallback(async () => {
    setBusy(true);
    await applyUpdate();
  }, []);

  if (mode !== "installed" || !open) return null;

  return (
    <div className="updateScrim" role="presentation" onClick={later}>
      <section className="updateCard" role="dialog" aria-modal="true" aria-labelledby="update-title" onClick={(event) => event.stopPropagation()} dir="rtl">
        <h2 id="update-title">في تحديث جديد</h2>
        <p>نزّل النسخة الجديدة من حاضر وكمّل من وين وقفت.</p>
        <div className="updateActions">
          <button type="button" className="updateNow" onClick={() => { void update(); }} disabled={busy}>{busy ? "جارٍ التحديث…" : "تحديث الآن"}</button>
          <button type="button" className="updateLater" onClick={later} disabled={busy}>لاحقًا</button>
        </div>
        <style jsx>{`
          .updateScrim{position:fixed;inset:0;z-index:1200;display:grid;place-items:end center;padding:16px;background:color-mix(in srgb, var(--dark-page) 72%, transparent);backdrop-filter:blur(4px)}
          .updateCard{width:min(100%,420px);box-sizing:border-box;padding:22px 20px 18px;border-radius:22px;background:var(--surface);color:var(--text-primary);box-shadow:var(--glass-shadow);border:1px solid var(--border-subtle)}
          .updateCard h2{margin:0 0 8px;font-size:17px;font-weight:800}
          .updateCard p{margin:0 0 18px;font-size:13px;line-height:1.7;color:var(--text-muted)}
          .updateActions{display:flex;gap:10px}
          .updateNow{flex:1;min-height:46px;border:0;border-radius:14px;background:var(--blue-bright);color:var(--light-white);font:inherit;font-size:14px;font-weight:800;cursor:pointer}
          .updateLater{min-height:46px;padding:0 18px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-primary);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
          .updateNow:disabled,.updateLater:disabled{opacity:.6;cursor:default}
        `}</style>
      </section>
    </div>
  );
}
