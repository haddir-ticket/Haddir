"use client";

import { isInstalled } from "@/lib/display-mode";
import { VAPID_PUBLIC_KEY } from "@/lib/push-config";

/**
 * The browser half of phone notifications, shared by the three places that show
 * it: the first-open prompt, the notifications screen, and the settings screen.
 * Every one of them asks only from a tap, and none of them does anything for a
 * person who says no.
 */

export type PushState = "checking" | "hidden" | "ready" | "working" | "subscribed" | "denied" | "ios-install" | "unsupported" | "error";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/**
 * What this browser can do right now. "ios-install" is not an error: it is the
 * iPhone case where Web Push only exists inside the Home Screen app, so the
 * screen explains that instead of offering a button that could not work.
 *
 * `installed` comes from the caller, which reads it after mount through
 * useDisplayMode. It is never "ios-install" inside the installed app: that is
 * the one case where the explanation would be telling someone to do what they
 * have already done.
 */
export async function readPushState(installed: boolean = isInstalled()): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) {
    if (isIos() && !installed) return "ios-install";
    return "unsupported";
  }
  if (isIos() && !installed) return "ios-install";
  if (Notification.permission === "denied") return "denied";
  const registration = await navigator.serviceWorker.getRegistration();
  const existing = registration ? await registration.pushManager.getSubscription() : null;
  return existing ? "subscribed" : "ready";
}

/** Ask, subscribe, and store the subscription. Call it from a tap. */
export async function enablePush(): Promise<PushState> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return permission === "denied" ? "denied" : "ready";
    const registration = await navigator.serviceWorker.getRegistration() ?? await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription()
      ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) });
    const response = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(subscription.toJSON()),
    });
    if (!response.ok) throw new Error("subscribe failed");
    return "subscribed";
  } catch {
    return "error";
  }
}

/** The one-time prompt's own memory: it shows once per browser, not per visit. */
const PROMPT_KEY = "haddir:push-prompt-v1";

export function promptAlreadyShown(): boolean {
  try {
    return window.localStorage.getItem(PROMPT_KEY) === "done";
  } catch {
    return false;
  }
}

export function markPromptShown(): void {
  try {
    window.localStorage.setItem(PROMPT_KEY, "done");
  } catch {
    /* a browser with no storage simply sees the prompt again */
  }
}
