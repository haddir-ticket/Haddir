"use client";

import { useCallback, useEffect, useState } from "react";

import { useDisplayMode } from "@/lib/display-mode";

/**
 * The install offer in the drawer, and the one place that decides whether there
 * is one.
 *
 * Three browsers behave three ways:
 *  - Chrome, Edge and Samsung Internet hand over a deferred
 *    `beforeinstallprompt`; the button raises it. The event can arrive long
 *    after mount, so it is captured by a listener and the button appears when it
 *    does, without a reload;
 *  - iOS Safari has no such event: the only way in is the Share sheet, so the
 *    button shows the two steps instead;
 *  - inside the installed app there is nothing to offer, so nothing is drawn.
 *
 * If the app is installed while the drawer is open, `appinstalled` clears the
 * offer on the spot.
 */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // On iOS every other browser is Safari's engine behind its own name, and none
  // of them can add to the home screen.
  return ios && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

export type InstallOffer = {
  /** Draw the item at all. */
  visible: boolean;
  /** The browser gave us a prompt we can raise from a tap. */
  canPrompt: boolean;
  /** The only route is the Share sheet, so show the steps instead. */
  manual: boolean;
  /** Raise the browser's prompt. Does nothing when there is none. */
  install: () => Promise<void>;
};

export function useInstallOffer(): InstallOffer {
  const mode = useDisplayMode();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [iosManual, setIosManual] = useState(false);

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
    setIosManual(isIosSafari());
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

  const canPrompt = Boolean(deferred);
  return {
    visible: mode === "browser" && !installed && (canPrompt || iosManual),
    canPrompt,
    manual: iosManual && !canPrompt,
    install,
  };
}
