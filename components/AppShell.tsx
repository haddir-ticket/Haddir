"use client";

import { startNavigation } from "@/lib/navigation-signal";
import NavigationProgress from "./NavigationProgress";
import RealtimeBridge from "./RealtimeBridge";
import FavoritesImporter from "./FavoritesImporter";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, Ticket, Heart, Menu, Bell, ArrowRight } from "lucide-react";
import useCapsuleDrag from "./useCapsuleDrag";
import styles from "./AppShell.module.css";
import { useSession } from "next-auth/react";
import GoogleSignInPrompt from "./GoogleSignInPrompt";
import { applyThemeMode, getThemeMode, saveSettings, type ThemeMode } from "@/lib/settings";
import { pageBuildId } from "@/lib/apply-update";
import UpdatePrompt from "./UpdatePrompt";
import LongPressGuard from "./LongPressGuard";
import { DATA_CHANGED_EVENT } from "@/lib/use-resource";


export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();  // A deny-list, not a whitelist. Every route that was not listed as public used
  // to count as private, so an unknown URL sent a signed-out visitor to a blank
  // screen: the shell returned null and the 404 page never painted. That blank
  // 200 is the soft 404 Google reported.
  const isPrivateRoute = ["/admin", "/role/", "/t/", "/tickets", "/favorites", "/notifications", "/settings"].some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix),
  );
  const [visible, setVisible] = useState(true);
  const visibleRef = useRef(true);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState("light");
  const [scrolled, setScrolled] = useState(false);

  // One registration for the whole app. It used to live on the home page only,
  // which left every event page, ticket page and settings screen without a
  // worker: no offline shell there, and no install offer either.
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [coinFlipping, setCoinFlipping] = useState(false);
  const [coinFlipFromDark, setCoinFlipFromDark] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const { bottomNavRef, capsuleDragging, onBottomPointerDown, onBottomPointerMove, onBottomPointerUp, onBottomPointerCancel, onBottomClickCapture } = useCapsuleDrag(styles.activeNav);


  useEffect(() => {
    if (isPrivateRoute && sessionStatus === "unauthenticated") router.replace("/");
  }, [isPrivateRoute, sessionStatus, router]);

  useEffect(() => {
    const mode = getThemeMode();
    setThemeMode(mode);
    setTheme(applyThemeMode(mode));
  }, []);

  useEffect(() => {
    const onThemeMode = (event: Event) => {
      const mode = (event as CustomEvent<ThemeMode>).detail;
      if (mode !== "light" && mode !== "dark" && mode !== "system") return;
      setThemeMode(mode);
      setTheme(applyThemeMode(mode));
    };
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemThemeChange = () => {
      if (themeMode === "system") setTheme(applyThemeMode("system"));
    };
    window.addEventListener("haddir:theme-mode", onThemeMode);
    media.addEventListener("change", onSystemThemeChange);
    return () => {
      window.removeEventListener("haddir:theme-mode", onThemeMode);
      media.removeEventListener("change", onSystemThemeChange);
    };
  }, [themeMode]);

  useEffect(() => { visibleRef.current = true; setVisible(true); }, [pathname]);

  useEffect(() => {
    const onUnreadCount = (event: Event) => setUnreadNotifications(Math.max(0, Number((event as CustomEvent<number>).detail) || 0));
    window.addEventListener("haddir:unread-notifications", onUnreadCount);
    return () => window.removeEventListener("haddir:unread-notifications", onUnreadCount);
  }, []);

  // The badge counts the same rows the notifications screen lists. It used to
  // start at a hardcoded 3, so the dot showed even with an empty list.
  useEffect(() => {
    if (sessionStatus !== "authenticated") { setUnreadNotifications(0); return; }
    let live = true;
    const load = () => {
      fetch("/api/notifications?build=" + encodeURIComponent(pageBuildId()), { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { unread?: boolean }[] | null) => {
          if (live && Array.isArray(data)) setUnreadNotifications(data.filter((row) => row.unread).length);
        })
        .catch(() => undefined);
    };
    load();
    // A live notice change refreshes the badge without waiting for a route change.
    const onChanged = (event: Event) => {
      const keys = ((event as CustomEvent<string[]>).detail ?? []) as string[];
      if (!keys.length || keys.includes("notifications")) load();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => { live = false; window.removeEventListener(DATA_CHANGED_EVENT, onChanged); };
  }, [sessionStatus, pathname]);

  useEffect(() => {
    const onDrawerState = (event: Event) => {
      const open = Boolean((event as CustomEvent<boolean>).detail);
      setMenuOpen(open);
      setOverlayOpen(open);
    };
    window.addEventListener("haddir:drawer-state", onDrawerState);
    return () => window.removeEventListener("haddir:drawer-state", onDrawerState);
  }, []);

  useEffect(() => {
    const onTicketSheetChange = (event: Event) => {
      const open = (event as CustomEvent<boolean>).detail;
      setOverlayOpen(open);
      if (!open) { visibleRef.current = true; setVisible(true); }
    };
    window.addEventListener("haddir:ticket-sheet", onTicketSheetChange);
    return () => window.removeEventListener("haddir:ticket-sheet", onTicketSheetChange);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    saveSettings({ theme: next });
    document.documentElement.dataset.theme = next;
    setThemeMode(next);
    setTheme(next);
  };

  useEffect(() => {
    let previousY = window.scrollY;
    setScrolled(previousY > 8);
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const updateVisible = (next: boolean) => {
      if (visibleRef.current === next) return;
      visibleRef.current = next;
      setVisible(next);
    };
    const onScroll = () => {
      const currentY = window.scrollY;
      setScrolled(currentY > 8);
      if (currentY < 12 || currentY < previousY) updateVisible(true);
      else if (currentY > previousY + 2) updateVisible(false);
      previousY = currentY;
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => updateVisible(true), 400);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (idleTimer) clearTimeout(idleTimer);
    };
  }, []);


  const showsHeader = pathname === "/" || pathname.startsWith("/tickets") || pathname.startsWith("/favorites") || pathname.startsWith("/notifications");
  if (isPrivateRoute && sessionStatus !== "authenticated") return null;
  return <>
    <GoogleSignInPrompt />
    <NavigationProgress />
    <FavoritesImporter />
      <UpdatePrompt />
      <RealtimeBridge />
      <LongPressGuard />
    {showsHeader && <header className={`${styles.header} ${scrolled ? styles.headerScrolled : ""}`} dir="rtl">
      {pathname === "/" ? <>
        <button type="button" className={`${styles.headerIcon} ${styles.menuButton} ${menuOpen ? styles.menuButtonOpen : ""}`} aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => window.dispatchEvent(new Event("haddir:toggle-drawer"))}><span className={styles.menuGlyph}><Menu /></span></button>
        <span className={styles.brandCapsule}><img className={styles.brandLogo} src={theme === "dark" ? "/logo/haddir-logo-dark.png" : "/logo/haddir-logo-light.png"} alt="Haddir" /></span>
        <div className={styles.headerActions}>{session?.user && <button type="button" className={`${styles.headerIcon} ${unreadNotifications > 0 ? styles.notificationsUnread : ""}`} aria-label={unreadNotifications > 0 ? "الإشعارات، لديك إشعارات غير مقروءة" : "الإشعارات"} onClick={() => { startNavigation(); router.push("/notifications"); }}><span className={styles.notificationBell}><Bell /></span>{unreadNotifications > 0 && <span className={styles.notificationDot} aria-hidden="true" />}</button>}<button
          type="button"
          className={`${styles.headerIcon} ${styles.themeToggle}`}
          onClick={() => {
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
              setCoinFlipping(false);
              toggleTheme();
              return;
            }
            setCoinFlipFromDark(theme === "dark");
            setCoinFlipping(true);
            toggleTheme();
          }}
          onAnimationEnd={() => setCoinFlipping(false)}
          aria-pressed={theme === "dark"}
          aria-label={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
        >
          <span className={`${styles.themeCoin} ${theme === "dark" ? styles.themeCoinDark : ""} ${coinFlipping ? styles.themeCoinFlipping : ""} ${coinFlipFromDark ? styles.themeCoinFromDark : ""}`} aria-hidden="true">
            <span className={styles.coinFaceFront}>
              <svg viewBox="0 0 40 40" focusable="false">
                <g fill="var(--navy)">
                  <circle cx="20" cy="20" r="6" />
                  <path d="M18.5 4h3v6h-3zM18.5 30h3v6h-3zM4 18.5h6v3H4zM30 18.5h6v3h-6zM8.1 6l4.2 4.2-2.1 2.1L6 8.1zM27.7 25.6l4.2 4.2-2.1 2.1-4.2-4.2zM31.9 6l2.1 2.1-4.2 4.2-2.1-2.1zM12.3 25.6l2.1 2.1-4.2 4.2-2.1-2.1z" />
                </g>
              </svg>
            </span>
            <span className={styles.coinFaceBack}>
              <svg viewBox="0 0 40 40" focusable="false">
                <path d="M26.8 5.8A15 15 0 1 0 34 29.2 13.2 13.2 0 0 1 26.8 5.8Z" fill="var(--white)" />
                <circle cx="27.5" cy="10" r="1.3" fill="var(--white)" />
                <circle cx="32" cy="15" r=".9" fill="var(--white)" />
              </svg>
            </span>
          </span>
        </button></div>
      </> : pathname.startsWith("/notifications") ? <>
        <button type="button" className={`${styles.headerIcon} ${styles.menuButton}`} onClick={() => { startNavigation(); router.push("/"); }} aria-label="العودة للرئيسية"><ArrowRight aria-hidden="true" /></button>
        <span className={`${styles.titleCapsule} ${styles.titleCapsuleInline}`}><h1 className={styles.titleText}>الإشعارات</h1></span>
        <span aria-hidden="true" />
      </> : <span className={styles.titleCapsule}><h1 className={styles.titleText}>{pathname.startsWith("/tickets") ? "تذاكري" : pathname.startsWith("/favorites") ? "المفضلة" : ""}</h1></span>}
    </header>}
    <div className={showsHeader ? styles.shellContent : undefined}>{children}</div>
    {session?.user && (pathname === "/" || pathname === "/tickets" || pathname === "/favorites") && <nav ref={bottomNavRef} dir="rtl" className={`${styles.bottom} ${pathname.startsWith("/tickets") ? styles.navTickets : pathname.startsWith("/favorites") ? styles.navFavorites : ""} ${capsuleDragging ? styles.bottomDragging : ""} ${visible && !overlayOpen ? "" : styles.bottomHidden}`} aria-label="التنقل الرئيسي" onPointerDown={onBottomPointerDown} onPointerMove={onBottomPointerMove} onPointerUp={onBottomPointerUp} onPointerCancel={onBottomPointerCancel} onClickCapture={onBottomClickCapture}>
      <Link href="/" prefetch aria-current={pathname === "/" ? "page" : undefined} className={pathname === "/" ? styles.activeNav : ""}><Home /><span>الرئيسية</span></Link>
      <Link href="/tickets" prefetch aria-current={pathname.startsWith("/tickets") ? "page" : undefined} className={pathname.startsWith("/tickets") ? styles.activeNav : ""}><Ticket /><span>تذاكري</span></Link>
      <Link href="/favorites" prefetch aria-current={pathname.startsWith("/favorites") ? "page" : undefined} className={pathname.startsWith("/favorites") ? styles.activeNav : ""}><Heart /><span>المفضلة</span></Link>
    </nav>}
  </>;
}
