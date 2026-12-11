"use client";

import { useEffect, useState } from "react";

/**
 * Whether this is the installed app or a browser tab.
 *
 * Only the browser knows: the server sends the same HTML for both, so the value
 * has to be read after mount. Everything that draws one of the two states asks
 * this hook and treats null as "not known yet", which is what stops the first
 * render from showing the card that belongs to the other case and swapping it a
 * moment later.
 */
export type DisplayMode = "installed" | "browser";

/** The installed app, by the two ways a browser reports it. */
export function isInstalled(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  // iOS Safari has no display-mode media query for this; it puts the flag on
  // the navigator instead.
  return Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function useDisplayMode(): DisplayMode | null {
  const [mode, setMode] = useState<DisplayMode | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(display-mode: standalone)");
    const read = () => setMode(isInstalled() ? "installed" : "browser");
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);

  return mode;
}
