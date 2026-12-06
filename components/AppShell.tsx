"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Ticket, Heart } from "lucide-react";
import styles from "./AppShell.module.css";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let previousY = window.scrollY;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      const currentY = window.scrollY;
      if (currentY < 12 || currentY < previousY) setVisible(true);
      else if (currentY > previousY + 2) setVisible(false);
      previousY = currentY;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setVisible(true), 400);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (idleTimer) clearTimeout(idleTimer);
    };
  }, []);

  return <>
    <div className={styles.pageTransition} key={pathname}>{children}</div>
    <nav className={`${styles.bottom} ${visible ? "" : styles.bottomHidden}`} aria-label="التنقل الرئيسي">
      <Link href="/" prefetch className={pathname === "/" ? styles.activeNav : ""}><Home /><span>الرئيسية</span></Link>
      <Link href="/tickets" prefetch className={pathname.startsWith("/tickets") ? styles.activeNav : ""}><Ticket /><span>تذاكري</span></Link>
      <Link href="/favorites" prefetch className={pathname.startsWith("/favorites") ? styles.activeNav : ""}><Heart /><span>المفضلة</span></Link>
    </nav>
  </>;
}
