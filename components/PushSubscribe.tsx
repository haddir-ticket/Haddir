"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";

import { enablePush, readPushState, type PushState } from "@/lib/push-client";
import styles from "./PushSubscribe.module.css";

/**
 * Turns phone notifications on for this device, from a tap, on the notifications
 * screen. Nothing here is required for the in-app bell: a person who ignores
 * this card, or says no to the browser prompt, keeps the experience they have.
 */
export default function PushSubscribe() {
  const [state, setState] = useState<PushState>("checking");

  useEffect(() => {
    let live = true;
    void readPushState().then((next) => { if (live) setState(next); }).catch(() => { if (live) setState("hidden"); });
    return () => { live = false; };
  }, []);

  const enable = useCallback(async () => {
    setState("working");
    setState(await enablePush());
  }, []);

  if (state === "checking" || state === "hidden" || state === "unsupported") return null;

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
