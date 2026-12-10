"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";

type Permission = "checking" | "allowed" | "denied";

export default function AdminAccessGate({ children, scope }: { children: ReactNode; scope?: "admin" | "bookings" }) {
  const { status } = useSession();
  const [permission, setPermission] = useState<Permission>("checking");

  useEffect(() => {
    if (status === "loading") {
      setPermission("checking");
      return;
    }
    if (status !== "authenticated") {
      setPermission("denied");
      return;
    }

    let current = true;
    setPermission("checking");
    const authorizationUrl = scope === "bookings" ? "/api/admin/authorization?scope=bookings" : "/api/admin/authorization";
    fetch(authorizationUrl, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unauthorized");
        return response.json() as Promise<{ allowed?: boolean }>;
      })
      .then((result) => {
        if (current) setPermission(result.allowed ? "allowed" : "denied");
      })
      .catch(() => {
        if (current) setPermission("denied");
      });

    return () => { current = false; };
  }, [status, scope]);

  if (status === "loading" || permission === "checking") return null;
  if (status !== "authenticated" || permission !== "allowed") {
    return (
      <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--page-bg)", color: "var(--text-primary)" }}>
        <section style={{ width: "min(100%, 420px)", padding: 28, border: "1px solid var(--border-subtle)", borderRadius: 22, background: "var(--surface)", textAlign: "center" }}>
          <p>ما عندك صلاحية</p>
          <button type="button" onClick={() => signOut()}>تسجيل الخروج</button>
          {" "}
          <Link href="/">الرجوع للرئيسية</Link>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
