"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";

import { roleHome } from "@/lib/roles";

type Permission = "checking" | "allowed" | "denied";

/**
 * The gate in front of every dashboard screen.
 *
 * A person whose role cannot use this screen is sent to the screen that fits it
 * rather than parked on a message. The message stays for the one case with
 * nowhere to go: a role with no destination of its own, or the destination
 * being this very screen, which would otherwise loop.
 */
export default function AdminAccessGate({ children, scope }: { children: ReactNode; scope?: "admin" | "bookings" }) {
  const { status, data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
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

  const destination = status === "authenticated" ? roleHome(session?.user?.role ?? null) : null;
  const moving = permission === "denied" && Boolean(destination) && destination !== pathname;

  useEffect(() => {
    if (moving && destination) router.replace(destination);
  }, [moving, destination, router]);

  if (status === "loading" || permission === "checking") return null;
  if (moving) {
    return (
      <main dir="rtl" style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "var(--page-bg)", color: "var(--text-muted)" }}>
        <p>جارٍ تحويلك إلى صفحتك…</p>
      </main>
    );
  }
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
