"use client";

import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useState, type ReactNode } from "react";
import { pendingBadgeBindings } from "@/lib/live-bindings";
import { subscribeLive } from "@/lib/realtime";
import {
  Bell,
  CalendarDays,
  ClipboardList,
  GitBranch,
  ScanLine,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  History,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";

import BackToSite from "@/components/BackToSite";
import { ROLE_LABELS, isUserRole, type UserRole } from "@/lib/roles";
import { useResource } from "@/lib/use-resource";
import styles from "./DashboardHeader.module.css";

type NavItem = {
  id: string;
  label: string;
  href: string;
  icon: typeof House;
  roles: UserRole[];
  badge?: "pending";
};

/**
 * The dashboard menu, in the owner's order. Settings, the audit log and the
 * security page still open on «قيد التجهيز»; they stay in the menu as they are
 * today until they are built.
 *
 * The roles on an item are the roles that can actually open it. An event
 * supervisor reviews bookings and nothing else, so the gate is not theirs: the
 * scanner page refuses them, and a menu entry that lands on «ما عندك صلاحية» is
 * worse than no entry at all.
 */
const NAV_ITEMS: NavItem[] = [
  { id: "home", label: "الرئيسية", href: "/admin", icon: LayoutDashboard, roles: ["owner", "admin_supervisor"] },
  { id: "events", label: "الفعاليات", href: "/admin/events", icon: CalendarDays, roles: ["owner", "admin_supervisor"] },
  { id: "bookings", label: "الحجوزات", href: "/admin/bookings", icon: ClipboardList, roles: ["owner", "admin_supervisor", "event_supervisor"], badge: "pending" },
  { id: "gate", label: "مسح التذاكر", href: "/role/organizer", icon: ScanLine, roles: ["owner", "admin_supervisor"] },
  { id: "finance", label: "المالية", href: "/admin/finance", icon: Wallet, roles: ["owner", "admin_supervisor"] },
  { id: "users", label: "المستخدمون والأدوار", href: "/admin/users", icon: Users, roles: ["owner", "admin_supervisor"] },
  { id: "assignment", label: "الإسناد", href: "/admin/assignment", icon: GitBranch, roles: ["owner", "admin_supervisor"] },
  { id: "notifications", label: "الإشعارات", href: "/admin#notifications", icon: Bell, roles: ["owner", "admin_supervisor"] },
  { id: "settings", label: "الإعدادات", href: "/admin#settings", icon: Settings, roles: ["owner", "admin_supervisor"] },
  { id: "audit", label: "السجل", href: "/admin#audit", icon: History, roles: ["owner", "admin_supervisor"] },
  { id: "security", label: "الحماية", href: "/admin#security", icon: ShieldCheck, roles: ["owner", "admin_supervisor"] },
  { id: "advertiser", label: "لوحة المعلن", href: "/advertiser", icon: TrendingUp, roles: ["advertiser"] },
];

export type DashboardIdentity = { role: UserRole | null; name: string };

/** Who is signed in: the role from the server, the name from the session. */
export function useDashboardIdentity(): DashboardIdentity {
  const { data: session } = useSession();
  const roleResource = useResource<{ role: UserRole | null }>("dashboard-session-role", async () => {
    const response = await fetch("/api/admin/authorization", { cache: "no-store" });
    const payload = (await response.json().catch(() => null)) as { role?: unknown } | null;
    const value = payload?.role;
    return { role: isUserRole(value) ? value : null };
  });
  const name = (session?.user?.name || "").trim() || (session?.user?.email || "").trim();
  return { role: roleResource.data?.role ?? null, name };
}

function usePendingCount(role: UserRole | null): number {
  const canReview = role === "owner" || role === "admin_supervisor" || role === "event_supervisor";
  useEffect(() => {
    if (!canReview) return;
    return subscribeLive(pendingBadgeBindings());
  }, [canReview]);
  const resource = useResource<number>("dashboard-pending-count", async () => {
    const response = await fetch("/api/admin/bookings", { cache: "no-store" });
    if (!response.ok) return 0;
    const rows = (await response.json()) as { status?: string }[];
    return Array.isArray(rows) ? rows.filter((row) => row.status === "pending").length : 0;
  }, { enabled: canReview });
  return canReview ? resource.data ?? 0 : 0;
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (!words.length) return "ح";
  return words.slice(0, 2).map((word) => Array.from(word)[0] ?? "").join("");
}

/**
 * One header for every dashboard screen: the screen's own title, the way to the
 * side menu, the signed-in person's role, and a house that leaves for the public
 * site. Nothing here is used by the public site or the customer screens.
 */
export default function DashboardHeader({
  title,
  subtitle,
  active,
  actions,
}: {
  title: string;
  subtitle?: string;
  active?: string;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { role, name } = useDashboardIdentity();
  const pending = usePendingCount(role);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const items = role ? NAV_ITEMS.filter((item) => item.roles.includes(role)) : [];

  return (
    <>
      <header className={styles.bar} dir="rtl">
        <button type="button" className={styles.iconButton} aria-label="فتح القائمة" aria-expanded={open} onClick={() => setOpen(true)}>
          <Menu size={20} />
        </button>
        <div className={styles.titles}>
          <h1>{title}</h1>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
        {role ? <span className={styles.chip}>{ROLE_LABELS[role]}</span> : null}
        <Link href="/" className={styles.iconButton} aria-label="الموقع الرئيسي" title="الموقع الرئيسي">
          <House size={19} />
        </Link>
      </header>

      <div className={open ? `${styles.scrim} ${styles.scrimOpen}` : styles.scrim} onClick={() => setOpen(false)} aria-hidden="true" />
      <aside className={open ? `${styles.drawer} ${styles.drawerOpen}` : styles.drawer} aria-label="قائمة لوحة التحكم" aria-hidden={!open}>
        <div className={styles.brandRow}>
          <span className={styles.brandMark}>ح</span>
          <span className={styles.brandName}>حاضر</span>
          <span className={styles.brandNote}>لوحة التحكم</span>
          <button type="button" className={styles.drawerClose} aria-label="إغلاق القائمة" onClick={() => setOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {role ? (
          <div className={styles.account}>
            <span className={styles.avatar}>{initials(name)}</span>
            <span className={styles.accountText}>
              <strong>{name || "حساب حاضر"}</strong>
              <small>{ROLE_LABELS[role]}</small>
            </span>
          </div>
        ) : null}

        <nav className={styles.nav} aria-label="أقسام لوحة التحكم">
          {items.map(({ id, label, href, icon: Icon, badge }) => (
            <Link key={id} href={href} className={active === id ? `${styles.link} ${styles.linkOn}` : styles.link} aria-current={active === id ? "page" : undefined} onClick={() => setOpen(false)}>
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
              {badge === "pending" && pending > 0 ? <span className={styles.badge}>{pending}</span> : null}
            </Link>
          ))}
          {!items.length ? <p className={styles.emptyNav}>ما في شاشات متاحة لهذا الحساب.</p> : null}
        </nav>

        <div className={styles.drawerFooter}>
          <BackToSite variant="drawer" />
          <button type="button" className={styles.logout} onClick={() => signOut()}>
            <LogOut size={18} />
            تسجيل الخروج
          </button>
        </div>
      </aside>

    </>
  );
}
