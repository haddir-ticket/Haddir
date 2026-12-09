"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LogIn, X } from "lucide-react";
import { signIn } from "next-auth/react";
import styles from "./AppShell.module.css";

export default function GoogleSignInPrompt() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("haddir:google-signin-prompt", show);
    return () => window.removeEventListener("haddir:google-signin-prompt", show);
  }, []);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className={styles.authPromptLayer} onClick={() => setOpen(false)}>
      <section className={styles.authPrompt} role="dialog" aria-modal="true" aria-labelledby="google-signin-title" dir="rtl" onClick={(event) => event.stopPropagation()}>
        <button type="button" className={styles.authPromptClose} onClick={() => setOpen(false)} aria-label="إغلاق"><X /></button>
        <span className={styles.authPromptIcon}><LogIn aria-hidden="true" /></span>
        <h2 id="google-signin-title">تسجيل الدخول مطلوب</h2>
        <p>سجّل الدخول عبر Google لمتابعة الحجز وحفظ فعالياتك المفضلة.</p>
        <button type="button" className={styles.authPromptGoogle} onClick={() => signIn("google", { callbackUrl: window.location.href })}>متابعة عبر Google</button>
        <button type="button" className={styles.authPromptCancel} onClick={() => setOpen(false)}>ليس الآن</button>
      </section>
    </div>,
    document.body,
  );
}
