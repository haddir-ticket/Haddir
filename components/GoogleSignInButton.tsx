"use client";

import { LogIn } from "lucide-react";
import { signIn, useSession } from "next-auth/react";
import s from "./HaddirHome.module.css";

export default function GoogleSignInButton() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <button type="button" className={s.loginButton} disabled>جارٍ التحقق...</button>;
  }

  if (session?.user) {
    const name = session.user.name || "حساب Google";
    return (
      <div className={s.drawerIntro} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 0 10px" }}>
        {session.user.image ? (
          <img src={session.user.image} alt="" referrerPolicy="no-referrer" style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
        ) : (
          <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0, background: "var(--blue-bright-13)", color: "var(--text-primary)", fontWeight: 700, fontSize: 18 }}>
            {name.trim().charAt(0) || "ح"}
          </span>
        )}
        <h3 style={{ margin: 0, overflowWrap: "anywhere" }}>{name}</h3>
      </div>
    );
  }

  return (
    <button type="button" className={s.loginButton} onClick={() => signIn("google", { callbackUrl: "/" })}>
      <LogIn /> تسجيل الدخول عبر Google
    </button>
  );
}
