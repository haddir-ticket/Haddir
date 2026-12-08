"use client";

import { LogIn, LogOut } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import s from "./HaddirHome.module.css";

export default function GoogleSignInButton() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <button type="button" className={s.loginButton} disabled>جارٍ التحقق...</button>;
  }

  if (session?.user) {
    return (
      <>
        <div className={s.drawerIntro}>
          <h3>{session.user.name || "حساب Google"}</h3>
        </div>
        <button type="button" className={s.loginButton} onClick={() => signOut({ callbackUrl: "/" })}>
          <LogOut /> تسجيل الخروج
        </button>
      </>
    );
  }

  return (
    <button type="button" className={s.loginButton} onClick={() => signIn("google", { callbackUrl: "/" })}>
      <LogIn /> تسجيل الدخول عبر Google
    </button>
  );
}
