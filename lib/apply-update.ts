"use client";

/**
 * Move onto the waiting worker (if there is one) and reload once it takes over.
 * Without the waiting worker a plain reload is enough.
 */
export async function applyUpdate(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const waiting = registration?.waiting;
    if (waiting) {
      await new Promise<void>((resolve) => {
        const done = () => resolve();
        navigator.serviceWorker.addEventListener("controllerchange", done, { once: true });
        waiting.postMessage({ type: "SKIP_WAITING" });
        window.setTimeout(done, 2500);
      });
    }
  } catch {
    /* fall through to the reload */
  }
  window.location.reload();
}

/** The build id this page was served with, from the meta tag the layout renders. */
export function pageBuildId(): string {
  if (typeof document === "undefined") return "";
  return document.querySelector('meta[name="haddir-build"]')?.getAttribute("content") ?? "";
}
