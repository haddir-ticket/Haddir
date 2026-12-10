"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { NAVIGATING_EVENT } from "@/lib/navigation-signal";
import HourglassLoader from "./HourglassLoader";
import styles from "./NavigationProgress.module.css";

const FAILSAFE_MS = 8000;

export default function NavigationProgress() {
  const pathname = usePathname();
  const [navigating, setNavigating] = useState(false);

  // The new route is mounted: drop the overlay.
  useEffect(() => {
    setNavigating(false);
  }, [pathname]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const start = () => {
      if (timer) clearTimeout(timer);
      setNavigating(true);
      timer = setTimeout(() => setNavigating(false), FAILSAFE_MS);
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("//")) return;
      const linkTarget = anchor.getAttribute("target");
      if (linkTarget && linkTarget !== "_self") return;
      if (href.split("#")[0] === window.location.pathname) return;
      start();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener(NAVIGATING_EVENT, start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(NAVIGATING_EVENT, start);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!navigating) return null;

  return (
    <div className={styles.layer} role="presentation">
      <div className={styles.card}>
        <HourglassLoader size={64} />
        <p className={styles.label}>جارٍ التحميل…</p>
      </div>
    </div>
  );
}
