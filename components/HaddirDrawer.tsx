'use client';

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  ChevronLeft, ArrowLeft, Settings, CircleHelp, Music2,
  Bookmark, SlidersHorizontal, CalendarCheck, Sparkles,
  Bell, Ticket, Info, FileText, ShieldCheck, LogOut
} from "lucide-react";
import s from "./HaddirHome.module.css";
import GoogleSignInButton from "./GoogleSignInButton";

type DemoRole = "attendee" | "organizer" | "artist" | "venue";

const role = "organizer" satisfies DemoRole;

const roleActions: { role: DemoRole; label: string; icon: typeof CalendarCheck }[] = [
  { role: "attendee", label: "تذاكري", icon: Ticket },
  { role: "organizer", label: "لوحة المعلن", icon: CalendarCheck },
  { role: "artist", label: "ملف الفنان", icon: Music2 },
  { role: "venue", label: "إدارة المكان", icon: Settings },
];

const DRAWER_LINK_URLS = {
  about: "/about",
  terms: "/terms",
  privacy: "/privacy",
};

const drawerLinks = [
  { label: "حول حاضر", icon: Info, href: DRAWER_LINK_URLS.about },
  { label: "الشروط والأحكام", icon: FileText, href: DRAWER_LINK_URLS.terms },
  { label: "سياسة الخصوصية", icon: ShieldCheck, href: DRAWER_LINK_URLS.privacy },
];

const menuItems = [
  { label: "تذاكري", icon: Ticket, href: "/tickets" },
  { label: "المفضلة", icon: Bookmark, href: "/favorites" },
  { label: "الإشعارات", icon: Bell, href: "/notifications" },
  { label: "الإعدادات", icon: SlidersHorizontal, href: "/settings" },
  { label: "مركز المساعدة", icon: CircleHelp, href: "/help" },
];

export default function HaddirDrawer() {
  const router = useRouter();
  const { data: session } = useSession();
  const visibleMenuItems = session?.user ? menuItems : menuItems.filter(({ href }) => href === "/help");
  const [drawer, setDrawer] = useState(false);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const drawerTouchStartX = useRef<number | null>(null);
  const drawerCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeDrawer = () => {
    if (!drawer || drawerClosing) return;
    setDrawerClosing(true);
    window.dispatchEvent(new CustomEvent("haddir:drawer-state", { detail: false }));
    if (drawerCloseTimer.current) clearTimeout(drawerCloseTimer.current);
    drawerCloseTimer.current = setTimeout(() => {
      setDrawer(false);
      setDrawerClosing(false);
    }, 240);
  };

  useEffect(() => {
    const toggleDrawer = () => {
      if (drawer) closeDrawer();
      else {
        setDrawerClosing(false);
        setDrawer(true);
        window.dispatchEvent(new CustomEvent("haddir:drawer-state", { detail: true }));
      }
    };
    window.addEventListener("haddir:toggle-drawer", toggleDrawer);
    return () => window.removeEventListener("haddir:toggle-drawer", toggleDrawer);
  }, [drawer, drawerClosing]);

  useEffect(() => {
    if (!drawer) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawer]);

  useEffect(() => () => {
    if (drawerCloseTimer.current) clearTimeout(drawerCloseTimer.current);
  }, []);

  const onDrawerTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    drawerTouchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const onDrawerTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const start = drawerTouchStartX.current;
    const end = event.changedTouches[0]?.clientX;
    if (start !== null && end !== undefined && end - start > 65) closeDrawer();
    drawerTouchStartX.current = null;
  };

  return drawer && typeof document !== "undefined" ? createPortal((
    <div className={`${s.layer} ${drawerClosing ? s.layerClosing : ""}`}>
      <button className={s.scrim} onClick={closeDrawer} aria-label="إغلاق" />
      <aside className={`${s.drawer} ${drawerClosing ? s.drawerClosing : ""}`} dir="rtl" onTouchStart={onDrawerTouchStart} onTouchEnd={onDrawerTouchEnd} onTouchCancel={onDrawerTouchEnd}>
        <header><b className={s.drawerBrand}>حاضر <span /></b><button className={`${s.icon} ${s.drawerClose}`} onClick={closeDrawer} aria-label="إغلاق القائمة"><ArrowLeft /></button></header>
        {!session?.user && <div className={s.drawerIntro}><h3>أهلًا بك في حاضر</h3><p>اكتشف فعاليات تجمعنا</p></div>}
        <GoogleSignInButton />
        <div className={s.drawerGroup}>
          {visibleMenuItems.map(({ label, icon: Icon, href }, i) => <button className={`${s.drawerLink} ${s.drawerItem}`} style={{ "--stagger": `${i * 40}ms` } as React.CSSProperties} key={label} onClick={href ? () => { closeDrawer(); router.push(href); } : undefined}><Icon />{label}<ChevronLeft className={s.linkArrow} /></button>)}
        </div>
        {session?.user && <div className={s.drawerGroup}>
          {roleActions.filter((action) => action.role === role).map(({ label, icon: Icon }, i) => <button className={`${s.drawerLink} ${s.drawerItem}`} style={{ "--stagger": `${(menuItems.length + i) * 40}ms` } as React.CSSProperties} key={label} onClick={() => { closeDrawer(); router.push("/advertiser"); }}><Icon />{label}<Sparkles className={s.linkArrow} /></button>)}
        </div>}
        {session?.user && <button type="button" className={`${s.drawerLink} ${s.drawerItem}`} style={{ background: "var(--favorite-red-soft-12)", color: "var(--favorite-red)", margin: "4px 0 10px", "--stagger": `${(menuItems.length + roleActions.length) * 40}ms` } as React.CSSProperties} onClick={() => signOut()}><LogOut style={{ color: "var(--favorite-red)" }} />تسجيل الخروج</button>}
        <div className={s.drawerUtilityLinks}>
          {drawerLinks.map(({ label, icon: Icon, href }) => <a className={s.drawerUtilityLink} href={href} key={label}><Icon />{label}</a>)}
        </div>
        <footer className={s.drawerFooter}>
          <strong>حاضر... خليك حاضر</strong>
          <small>© <a href="https://haddir.net" target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none" }}>haddir.net</a> 2026</small>
        </footer>
      </aside>
    </div>
  ), document.body) : null;
}
