"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { BellRing } from "lucide-react";

import { markPromptShown, promptAlreadyShown } from "@/lib/push-client";
import { usePush } from "@/lib/use-push";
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
  const alreadyShown = promptAlreadyShown();
  const { state, setState, enable } = usePush({
    enabled: status === "authenticated" && !alreadyShown,
    errorState: "hidden",
  });

  // Nothing to ask for: record it so the card does not come back.
  useEffect(() => {
    if (state === "unsupported" || state === "denied" || state === "subscribed") {
      markPromptShown();
      setState("hidden");
    }
  }, [state, setState]);

  const dismiss = () => {
    markPromptShown();
    setState("hidden");
  };

  const ask = async () => {
    const next = await enable();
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
            <button type="button" className={styles.primary} onClick={() => { void ask(); }} disabled={state === "working"}>
              {state === "working" ? "جارٍ التفعيل…" : "فعّل الإشعارات"}
            </button>
            <button type="button" className={styles.ghost} onClick={dismiss}>لاحقًا</button>
          </>
        )}
      </div>
    </section>
  );
}
