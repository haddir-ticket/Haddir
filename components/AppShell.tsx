"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, Ticket, Heart, Menu, Bell } from "lucide-react";
import styles from "./AppShell.module.css";
import { applyThemeMode, getThemeMode, saveSettings, type ThemeMode } from "@/lib/settings";


function cubicBezierProgress(progress: number, x1: number, y1: number, x2: number, y2: number) {
  const coordinate = (t: number, a: number, b: number) =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let low = 0;
  let high = 1;
  let t = progress;
  for (let i = 0; i < 12; i++) {
    const x = coordinate(t, x1, x2);
    if (Math.abs(x - progress) < 0.001) break;
    if (x < progress) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return coordinate(t, y1, y2);
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const capsulePathnameRef = useRef(pathname);
  const capsuleCleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [visible, setVisible] = useState(true);
  const visibleRef = useRef(true);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState("light");
  const [themeMode, setThemeMode] = useState<ThemeMode>("light");
  const [coinFlipping, setCoinFlipping] = useState(false);
  const [coinFlipFromDark, setCoinFlipFromDark] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(3);
  const [capsuleDragging, setCapsuleDragging] = useState(false);
  const bottomNavRef = useRef<HTMLElement | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const capsuleRafRef = useRef<number | null>(null);
  const pointerRef = useRef<{
    pointerId: number;
    startX: number;
    startShift: number;
    currentShift: number;
    originalIndex: number;
    capsuleWidth: number;
    started: boolean;
  } | null>(null);
  const suppressNavClickRef = useRef(false);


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
    if (capsulePathnameRef.current === pathname) return;
    capsulePathnameRef.current = pathname;
    if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
    capsuleCleanupTimerRef.current = null;
    bottomNavRef.current?.style.removeProperty("--capsule-translate");
    setCapsuleDragging(false);
  }, [pathname]);

  useEffect(() => {
    const onUnreadCount = (event: Event) => setUnreadNotifications(Math.max(0, Number((event as CustomEvent<number>).detail) || 0));
    window.addEventListener("haddir:unread-notifications", onUnreadCount);
    return () => window.removeEventListener("haddir:unread-notifications", onUnreadCount);
  }, []);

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
    let idleTimer: ReturnType<typeof setTimeout> | null = null;
    const updateVisible = (next: boolean) => {
      if (visibleRef.current === next) return;
      visibleRef.current = next;
      setVisible(next);
    };
    const onScroll = () => {
      const currentY = window.scrollY;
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


  const getCurrentNavIndex = () =>
    pathname.startsWith("/tickets") ? 1 : pathname.startsWith("/favorites") ? 2 : 0;

  const clearCapsuleHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
  };

  const writeCapsuleShift = (shift: number) => {
    const nav = bottomNavRef.current;
    if (!nav) return;
    if (capsuleRafRef.current !== null) cancelAnimationFrame(capsuleRafRef.current);
    capsuleRafRef.current = requestAnimationFrame(() => {
      nav.style.setProperty("--capsule-translate", `${shift}px`);
      capsuleRafRef.current = null;
    });
  };

  const finishCapsule = (targetIndex: number, navigate: boolean) => {
    const nav = bottomNavRef.current;
    const targetPath = ["/", "/tickets", "/favorites"][targetIndex];
    pointerRef.current = null;
    if (!navigate || targetPath === pathname) {
      if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
      capsuleCleanupTimerRef.current = null;
      setCapsuleDragging(false);
      if (nav) nav.style.removeProperty("--capsule-translate");
      return;
    }

    if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
    capsuleCleanupTimerRef.current = setTimeout(() => {
      capsuleCleanupTimerRef.current = null;
      if (capsulePathnameRef.current === pathname) {
        nav?.style.removeProperty("--capsule-translate");
        setCapsuleDragging(false);
      }
    }, 1200);

    try {
      router.push(targetPath);
    } catch {
      if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
      capsuleCleanupTimerRef.current = null;
      setCapsuleDragging(false);
      if (nav) nav.style.removeProperty("--capsule-translate");
    }
  };

  const settleCapsule = (targetIndex: number, navigate: boolean) => {
    const nav = bottomNavRef.current;
    const pointer = pointerRef.current;
    if (!nav || !pointer) {
      pointerRef.current = null;
      setCapsuleDragging(false);
      return;
    }
    clearCapsuleHold();
    if (capsuleRafRef.current !== null) cancelAnimationFrame(capsuleRafRef.current);
    capsuleRafRef.current = null;
    const startShift = pointer.currentShift;
    const targetShift = -targetIndex * pointer.capsuleWidth;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion || Math.abs(targetShift - startShift) < 0.5) {
      nav.style.setProperty("--capsule-translate", `${targetShift}px`);
      finishCapsule(targetIndex, navigate);
      return;
    }
    const startedAt = performance.now();
    const duration = 200;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = cubicBezierProgress(progress, 0.25, 0.1, 0.25, 1);
      const shift = startShift + (targetShift - startShift) * eased;
      nav.style.setProperty("--capsule-translate", `${shift}px`);
      pointer.currentShift = shift;
      if (progress < 1) capsuleRafRef.current = requestAnimationFrame(animate);
      else {
        capsuleRafRef.current = null;
        finishCapsule(targetIndex, navigate);
      }
    };
    capsuleRafRef.current = requestAnimationFrame(animate);
  };

  const onBottomPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || capsuleDragging) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const activeLink = target.closest("a");
    if (!activeLink || !activeLink.classList.contains(styles.activeNav)) return;
    const nav = bottomNavRef.current;
    if (!nav) return;
    clearCapsuleHold();
    const index = getCurrentNavIndex();
    const rect = nav.getBoundingClientRect();
    const capsuleWidth = (rect.width - 16) / 3;
    const baseShift = -index * capsuleWidth;
    pointerRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startShift: baseShift,
      currentShift: baseShift,
      originalIndex: index,
      capsuleWidth,
      started: false,
    };
    holdTimerRef.current = setTimeout(() => {
      const pointer = pointerRef.current;
      if (!pointer || pointer.pointerId !== event.pointerId) return;
      pointer.started = true;
      setCapsuleDragging(true);
      nav.setPointerCapture(event.pointerId);
      nav.style.setProperty("--capsule-translate", `${pointer.startShift}px`);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        try { navigator.vibrate?.(10); } catch {}
      }
    }, 150);
  };

  const onBottomPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    const nav = bottomNavRef.current;
    if (!pointer || !pointer.started || pointer.pointerId !== event.pointerId || !nav) return;
    event.preventDefault();
    const rawShift = pointer.startShift + event.clientX - pointer.startX;
    pointer.currentShift = Math.max(-2 * pointer.capsuleWidth, Math.min(0, rawShift));
    writeCapsuleShift(pointer.currentShift);
  };

  const onBottomPointerUp = (event: React.PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    clearCapsuleHold();
    if (!pointer.started) {
      pointerRef.current = null;
      return;
    }
    suppressNavClickRef.current = true;
    const nearestIndex = Math.max(0, Math.min(2, Math.round(-pointer.currentShift / pointer.capsuleWidth)));
    settleCapsule(nearestIndex, true);
  };

  const onBottomPointerCancel = (event: React.PointerEvent<HTMLElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    clearCapsuleHold();
    suppressNavClickRef.current = false;
    if (pointer.started) settleCapsule(pointer.originalIndex, false);
    else pointerRef.current = null;
  };

  const onBottomClickCapture = (event: React.MouseEvent<HTMLElement>) => {
    if (!suppressNavClickRef.current) return;
    suppressNavClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  useEffect(() => () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    if (capsuleCleanupTimerRef.current) clearTimeout(capsuleCleanupTimerRef.current);
    capsuleCleanupTimerRef.current = null;
    if (capsuleRafRef.current !== null) cancelAnimationFrame(capsuleRafRef.current);
  }, []);

  return <>
    {(pathname === "/" || pathname.startsWith("/tickets") || pathname.startsWith("/favorites")) && <header className={styles.header} dir="rtl">
      {pathname === "/" ? <>
        <button type="button" className={`${styles.headerIcon} ${styles.menuButton} ${menuOpen ? styles.menuButtonOpen : ""}`} aria-label={menuOpen ? "إغلاق القائمة" : "فتح القائمة"} aria-expanded={menuOpen} onClick={() => window.dispatchEvent(new Event("haddir:toggle-drawer"))}><span className={styles.menuGlyph}><Menu /></span></button>
        <img className={styles.brandLogo} src={theme === "dark" ? "/logo/haddir-logo-dark.png" : "/logo/haddir-logo-light.png"} alt="Haddir" />
        <div className={styles.headerActions}><button type="button" className={`${styles.headerIcon} ${unreadNotifications > 0 ? styles.notificationsUnread : ""}`} aria-label={unreadNotifications > 0 ? "الإشعارات، لديك إشعارات غير مقروءة" : "الإشعارات"} onClick={() => router.push("/notifications")}><span className={styles.notificationBell}><Bell /></span>{unreadNotifications > 0 && <span className={styles.notificationDot} aria-hidden="true" />}</button><button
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
                <g fill="#252943">
                  <circle cx="20" cy="20" r="6" />
                  <path d="M18.5 4h3v6h-3zM18.5 30h3v6h-3zM4 18.5h6v3H4zM30 18.5h6v3h-6zM8.1 6l4.2 4.2-2.1 2.1L6 8.1zM27.7 25.6l4.2 4.2-2.1 2.1-4.2-4.2zM31.9 6l2.1 2.1-4.2 4.2-2.1-2.1zM12.3 25.6l2.1 2.1-4.2 4.2-2.1-2.1z" />
                </g>
              </svg>
            </span>
            <span className={styles.coinFaceBack}>
              <svg viewBox="0 0 40 40" focusable="false">
                <path d="M26.8 5.8A15 15 0 1 0 34 29.2 13.2 13.2 0 0 1 26.8 5.8Z" fill="#fff" />
                <circle cx="27.5" cy="10" r="1.3" fill="#fff" />
                <circle cx="32" cy="15" r=".9" fill="#fff" />
              </svg>
            </span>
          </span>
        </button></div>
      </> : <h1>{pathname.startsWith("/tickets") ? "تذاكري" : pathname.startsWith("/favorites") ? "المفضلة" : ""}</h1>}
    </header>}
    <div className={styles.pageTransition} key={pathname}>{children}</div>
    {!pathname.startsWith("/events/") && pathname !== "/notifications" && pathname !== "/settings" && !pathname.startsWith("/settings/") && <nav ref={bottomNavRef} dir="rtl" className={`${styles.bottom} ${pathname.startsWith("/tickets") ? styles.navTickets : pathname.startsWith("/favorites") ? styles.navFavorites : ""} ${capsuleDragging ? styles.bottomDragging : ""} ${visible && !overlayOpen ? "" : styles.bottomHidden}`} aria-label="التنقل الرئيسي" onPointerDown={onBottomPointerDown} onPointerMove={onBottomPointerMove} onPointerUp={onBottomPointerUp} onPointerCancel={onBottomPointerCancel} onClickCapture={onBottomClickCapture}>
      <Link href="/" prefetch aria-current={pathname === "/" ? "page" : undefined} className={pathname === "/" ? styles.activeNav : ""}><Home /><span>الرئيسية</span></Link>
      <Link href="/tickets" prefetch aria-current={pathname.startsWith("/tickets") ? "page" : undefined} className={pathname.startsWith("/tickets") ? styles.activeNav : ""}><Ticket /><span>تذاكري</span></Link>
      <Link href="/favorites" prefetch aria-current={pathname.startsWith("/favorites") ? "page" : undefined} className={pathname.startsWith("/favorites") ? styles.activeNav : ""}><Heart /><span>المفضلة</span></Link>
    </nav>}
  </>;
}
