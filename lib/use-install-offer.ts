"use client";

import { useCallback, useEffect, useState } from "react";

import { useDisplayMode } from "@/lib/display-mode";

/**
 * The install offer in the drawer, and the one place that decides whether there
 * is one.
 *
 * It appears only when a tap can actually install the app: the browser has to
 * hand over a deferred `beforeinstallprompt`, and the tap raises it. Written
 * instructions are deliberately not offered, so a browser that never fires the
 * event, which is most of them until Chrome decides the person is engaged,
 * simply shows no item at all.
 *
 * The event can arrive long after mount, so a listener captures it and the item
 * appears without a reload. Inside the installed app nothing is drawn, and
 * `appinstalled` clears the item the moment it fires.
 */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallOffer = {
  /** Draw the item at all: not installed, in a browser, with a real prompt. */
  visible: boolean;
  /** Raise the browser's prompt. */
  install: () => Promise<void>;
};

export function useInstallOffer(): InstallOffer {
  const mode = useDisplayMode();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      // Without this the browser shows its own banner and the event is lost to us.
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt();
    // One prompt per page load: the browser will not hand it over again.
    setDeferred(null);
  }, [deferred]);

  return {
    visible: mode === "browser" && !installed && Boolean(deferred),
    install,
  };
}
