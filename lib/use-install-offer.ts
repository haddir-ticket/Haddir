"use client";

import { useCallback, useEffect, useState } from "react";

import { useDisplayMode } from "@/lib/display-mode";

/**
 * The install offer in the drawer, and the one place that decides whether there
 * is one.
 *
 * The item exists whenever the app is not already installed, because the way in
 * exists in every browser, it is only the shape that differs:
 *  - Chrome, Edge and Samsung Internet hand over a deferred
 *    `beforeinstallprompt`; a tap raises it. The event can arrive long after
 *    mount, so a listener captures it and the item upgrades itself from the
 *    written steps to the real prompt without a reload;
 *  - without that event there are still steps that work: the browser menu on
 *    Android, the Share sheet on iOS Safari, the address bar on a desktop;
 *  - inside the installed app there is nothing to offer, so nothing is drawn.
 *
 * If the app is installed while the drawer is open, `appinstalled` clears the
 * offer on the spot.
 */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export type InstallSteps = "ios" | "android" | "desktop";

function readSteps(): InstallSteps {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export type InstallOffer = {
  /** Draw the item at all: not installed, and the browser is the browser. */
  visible: boolean;
  /** The browser gave us a prompt we can raise from a tap. */
  canPrompt: boolean;
  /** Which written steps to show when there is no prompt. */
  steps: InstallSteps;
  /** Raise the browser's prompt. Does nothing when there is none. */
  install: () => Promise<void>;
};

export function useInstallOffer(): InstallOffer {
  const mode = useDisplayMode();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [steps, setSteps] = useState<InstallSteps>("desktop");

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
    setSteps(readSteps());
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
    visible: mode === "browser" && !installed,
    canPrompt: Boolean(deferred),
    steps,
    install,
  };
}
