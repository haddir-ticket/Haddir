"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { BellRing } from "lucide-react";

import { enablePush, markPromptShown, promptAlreadyShown, readPushState, type PushState } from "@/lib/push-client";
import styles from "./PushPrompt.module.css";

/**
 * The one ask. The first time a signed-in person lands on the site they get a
 * compact card with one button, and the browser's own dialog only appears from
 * that tap. It shows once per browser (a flag in local storage), it never
 * covers the page, and it stays out of the way for anyone who cannot receive
 * push or already said no: the settings screen is where that changes.
 */
export default function PushPrompt() {
  const { status } = useSession();
  const [state, setState] = useState<PushState>("checking");

  useEffect(() => {
    if (status !== "authenticated" || promptAlreadyShown()) {
      setState("hidden");
      return;
    }
    let live = true;
    void readPushState().then((next) => {
      if (!live) return;
      if (next === "unsupported" || next === "denied" || next === "subscribed") {
        markPromptShown();
        setState("hidden");
        return;
      }
      setState(next);
    }).catch(() => { if (live) setState("hidden"); });
    return () => { live = false; };
  }, [status]);

  const dismiss = () => {
    markPromptShown();
    setState("hidden");
  };

  const enable = async () => {
    setState("working");
    const next = await enablePush();
    markPromptShown();
    setState(next === "error" ? "error" : "hidden");
  };

  if (state === "checking" || state === "hidden") return null;

  return (
    <section className={styles.prompt} aria-live="polite">
      <span className={styles.icon}><BellRing aria-hidden="true" /></span>
      <div className={styles.body}>
        <strong>خلّي حاضر ينبّهك</strong>
        {state === "ios-install"
          ? <p>على الآيفون الإشعارات تشتغل بعد ما تضيف حاضر للشاشة الرئيسية: زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح حاضر من الأيقونة.</p>
          : <p>نوصّل لك إشعار على تلفونك لما يوصلك حجز معتمد أو إشعار جديد من الإدارة.</p>}
        {state === "error" ? <p className={styles.error}>ما قدرنا نفعّل الإشعارات. تقدر تجرّب من الإعدادات.</p> : null}
      </div>
      <div className={styles.actions}>
        {state === "ios-install" ? (
          <button type="button" className={styles.ghost} onClick={dismiss}>تمام</button>
        ) : (
          <>
            <button type="button" className={styles.primary} onClick={() => { void enable(); }} disabled={state === "working"}>
              {state === "working" ? "جارٍ التفعيل…" : "فعّل الإشعارات"}
            </button>
            <button type="button" className={styles.ghost} onClick={dismiss}>لاحقًا</button>
          </>
        )}
      </div>
    </section>
  );
}
