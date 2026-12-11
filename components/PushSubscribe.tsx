"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";

import { VAPID_PUBLIC_KEY } from "@/lib/push-config";
import styles from "./PushSubscribe.module.css";

/**
 * Turns phone notifications on for this device, from a tap. Nothing here is
 * required for the in-app bell: a person who ignores this card, or says no to
 * the browser prompt, keeps exactly the experience they have today.
 *
 * iPhone is the case worth being honest about: Web Push there only exists for a
 * web app added to the Home Screen, so a Safari tab gets instructions instead of
 * a button that could not work.
 */

type State = "checking" | "hidden" | "ready" | "working" | "subscribed" | "denied" | "ios-install" | "error";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  return Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export default function PushSubscribe() {
  const [state, setState] = useState<State>("checking");

  useEffect(() => {
    let live = true;
    const check = async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        if (live) setState(isIos() && !isInstalled() ? "ios-install" : "hidden");
        return;
      }
      if (isIos() && !isInstalled()) {
        if (live) setState("ios-install");
        return;
      }
      if (Notification.permission === "denied") {
        if (live) setState("denied");
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      const existing = registration ? await registration.pushManager.getSubscription() : null;
      if (live) setState(existing ? "subscribed" : "ready");
    };
    void check().catch(() => { if (live) setState("hidden"); });
    return () => { live = false; };
  }, []);

  const enable = useCallback(async () => {
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "ready");
        return;
      }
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
      setState("subscribed");
    } catch {
      setState("error");
    }
  }, []);

  if (state === "checking" || state === "hidden") return null;

  return (
    <section className={styles.card} aria-live="polite">
      <span className={styles.icon}><BellRing aria-hidden="true" /></span>
      <div className={styles.body}>
        {state === "subscribed" ? <p className={styles.done}>إشعارات التلفون مفعّلة على هذا الجهاز.</p> : null}

        {state === "ready" || state === "working" ? <>
          <p className={styles.text}>خلّي حاضر ينبّهك على تلفونك لما يوصلك إشعار جديد، حتى لو التطبيق مسكّر.</p>
          <button type="button" className={styles.button} onClick={() => { void enable(); }} disabled={state === "working"}>
            <BellRing aria-hidden="true" />{state === "working" ? "جارٍ التفعيل…" : "فعّل إشعارات التلفون"}
          </button>
        </> : null}

        {state === "error" ? <>
          <p className={styles.text}>ما قدرنا نفعّل الإشعارات. جرّب مرة تانية.</p>
          <button type="button" className={styles.button} onClick={() => { void enable(); }}>
            <BellRing aria-hidden="true" />حاول تاني
          </button>
        </> : null}

        {state === "denied" ? <p className={styles.text}>الإشعارات موقوفة لهذا الموقع من إعدادات التلفون. لو غيّرت رأيك، فعّلها من إعدادات المتصفح ← الإشعارات، وارجع لهنا.</p> : null}

        {state === "ios-install" ? <p className={styles.text}>على الآيفون، إشعارات التلفون تشتغل بس بعد ما تضيف حاضر للشاشة الرئيسية: من سفاري اضغط زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح حاضر من الأيقونة وفعّل الإشعارات من هنا.</p> : null}
      </div>
    </section>
  );
}
