"use client";

import { clockLabel } from "@/lib/format";
import { startNavigation } from "@/lib/navigation-signal";
import { useResource } from "@/lib/use-resource";
import { bellBindings } from "@/lib/live-bindings";
import { subscribeLive } from "@/lib/realtime";
import ScreenState from "@/components/ScreenState";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, X, Bell, Info, CheckCheck, Ticket, Clock, ClipboardList } from "lucide-react";
import { clearPendingBookingNotice, readPendingBookingNotices, setPendingBookingNoticeRead } from "./pending-booking-notice";
import { applyUpdate, pageBuildId } from "@/lib/apply-update";
import PushSubscribe from "@/components/PushSubscribe";
import styles from "./notifications.module.css";

type NoticeKind = "accepted" | "rejected" | "reminder" | "system" | "pending" | "new_booking" | "welcome"
  | "reminder_72h" | "reminder_24h" | "reminder_6h"
  | "reminder_fav_24h" | "reminder_fav_48h" | "reminder_fav_72h" | "reminder_fav_event_24h";
type Notice = { id: number | string; kind: NoticeKind; title: string; body: string; ageMinutes: number; unread: boolean; ticket?: string; reason?: string; status?: string; createdAt?: string };
type ServerNotice = { id: string; kind: NoticeKind; title: string; body: string; ticket?: string; unread: boolean; createdAt?: string };



function formatNoticeTime(ageMinutes: number, createdAt?: string) {
  const now = new Date();
  const date = createdAt ? new Date(createdAt) : new Date(now.getTime() - ageMinutes * 60_000);
  const effectiveAge = createdAt ? Math.max(0, (now.getTime() - date.getTime()) / 60_000) : ageMinutes;
  if (effectiveAge < 1) return "الآن";
  if (effectiveAge < 180) {
    if (effectiveAge < 60) return "قبل " + Math.max(1, Math.round(effectiveAge)) + " دقيقة";
    const hours = Math.floor(effectiveAge / 60);
    const minutes = Math.round(effectiveAge % 60);
    return minutes ? "قبل " + hours + " ساعة و" + minutes + " دقيقة" : "قبل " + hours + " ساعة";
  }
  const { clock, period } = clockLabel(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.getFullYear() === yesterday.getFullYear() && date.getMonth() === yesterday.getMonth() && date.getDate() === yesterday.getDate()) {
    return "أمس " + clock + (period === "AM" ? " ص" : " م");
  }
  return clock + (period === "AM" ? " ص" : " م");
}

function NoticeIcon({ kind }: { kind: NoticeKind }) {
  if (kind === "accepted") return <Check aria-hidden="true" />;
  if (kind === "rejected") return <X aria-hidden="true" />;
  if (kind === "reminder" || kind.startsWith("reminder_")) return <Bell aria-hidden="true" />;
  if (kind === "pending") return <Clock aria-hidden="true" />;
  if (kind === "new_booking") return <ClipboardList aria-hidden="true" />;
  if (kind === "welcome") return <Check aria-hidden="true" />;
  return <Info aria-hidden="true" />;
}

export default function NotificationsPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [tab, setTab] = useState<"unread" | "read">("unread");
  const unreadCount = notices.filter((notice) => notice.unread).length;
  const visibleNotices = useMemo(() => notices.filter((notice) => tab === "unread" ? notice.unread : !notice.unread), [notices, tab]);

  // A stored «waiting for approval» card is only true while the booking is still
  // pending, so ask the server first and drop anything that moved on. A notice
  // saved before booking numbers were stored cannot be checked, so it is dropped
  // too rather than shown on trust.
  useEffect(() => {
    let live = true;
    void (async () => {
      const saved = readPendingBookingNotices();
      if (!saved.length) return;
      const stillPending: Notice[] = [];
      for (const item of saved) {
        if (!item.bookingNo) { clearPendingBookingNotice(item.id); continue; }
        const response = await fetch(`/api/bookings/status?bookingNo=${encodeURIComponent(item.bookingNo)}`, { cache: "no-store" }).catch(() => null);
        const payload = response && response.ok ? await response.json().catch(() => null) : null;
        if (payload?.status === "pending") {
          stillPending.push({ id: item.id, kind: "pending", title: item.title, body: item.body, status: item.status, ageMinutes: 0, unread: item.unread, createdAt: item.time });
        } else {
          clearPendingBookingNotice(item.id);
        }
      }
      if (!live || !stillPending.length) return;
      setNotices((current) => [...stillPending, ...current.filter((notice) => !stillPending.some((item) => item.id === notice.id))]);
    })();
    return () => { live = false; };
  }, []);

  const signedInEmail = session?.user?.email ?? "";
  useEffect(() => {
    if (!signedInEmail) return;
    return subscribeLive(bellBindings(signedInEmail));
  }, [signedInEmail]);

  const notifications = useResource<ServerNotice[]>("notifications", async () => {
    const response = await fetch("/api/notifications?build=" + encodeURIComponent(pageBuildId()), { cache: "no-store" });
    if (!response.ok) throw new Error("تعذّر تحميل الإشعارات");
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }, { enabled: Boolean(session?.user) });

  useEffect(() => {
    if (!notifications.data) return;
    const serverNotices: Notice[] = notifications.data.map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      ageMinutes: 0,
      unread: item.unread,
      ticket: item.ticket,
      createdAt: item.createdAt,
    }));
    setNotices((current) => [
      ...serverNotices,
      ...current.filter((notice) => typeof notice.id === "string" && notice.id.startsWith("pending-booking-")),
    ]);
  }, [notifications.data]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("haddir:unread-notifications", { detail: unreadCount }));
  }, [unreadCount]);

  const markRead = (id: number | string) => {
    setNotices((current) => current.map((notice) => notice.id === id ? { ...notice, unread: false } : notice));
    if (typeof id === "string" && id.startsWith("pending-booking-")) {
      setPendingBookingNoticeRead(id, false);
      return;
    }
    if (typeof id === "string" && id.startsWith("update:")) return;
    if (typeof id === "string") {
      void fetch("/api/notifications", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      }).catch(() => {});
    }
  };
  const markAllRead = () => {
    setNotices((current) => current.map((notice) => ({ ...notice, unread: false })));
    readPendingBookingNotices().forEach((notice) => setPendingBookingNoticeRead(notice.id, false));
    void fetch("/api/notifications", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ all: true }),
    }).catch(() => {});
  };
  const openAccepted = (notice: Notice) => {
    if (notice.unread) setNotices((current) => current.map((item) => item.id === notice.id ? { ...item, unread: false } : item));
    startNavigation();
      router.push(notice.ticket ? "/tickets?ticket=" + encodeURIComponent(notice.ticket) : "/tickets");
  };

  return <main className={styles.notificationsPage} dir="rtl">
    {!session?.user ? <div className={styles.notificationsEmpty}><p>ستظهر الإشعارات هنا بعد تسجيل الدخول</p></div> : <>
    <PushSubscribe />
    <div className={styles.notificationsTools}>
      <button type="button" className={styles.markAllRead} onClick={markAllRead} disabled={unreadCount === 0}><CheckCheck aria-hidden="true" /> تعليم الكل كمقروء</button>
    </div>
    <div className={styles.notificationTabs} role="tablist" aria-label="حالة الإشعارات">
      <button type="button" role="tab" aria-selected={tab === "unread"} className={tab === "unread" ? styles.notificationTabActive : ""} onClick={() => setTab("unread")}>غير مقروءة <span>{unreadCount}</span></button>
      <button type="button" role="tab" aria-selected={tab === "read"} className={tab === "read" ? styles.notificationTabActive : ""} onClick={() => setTab("read")}>مقروءة</button>
    </div>
    <ScreenState status={notifications.status} error={notifications.error} onRetry={notifications.reload} label="جارٍ تحميل إشعاراتك…">
    {visibleNotices.length ? <div className={styles.notificationList}>
      {visibleNotices.map((notice) => {
        const openBooking = notice.id.toString().startsWith("update:")
          ? () => { void applyUpdate(); }
          : notice.kind === "new_booking"
            ? () => { if (notice.unread) markRead(notice.id); startNavigation(); router.push("/admin/bookings"); }
            : undefined;
        const card = <article role={openBooking ? "button" : undefined} tabIndex={openBooking ? 0 : undefined} onClick={openBooking} onKeyDown={openBooking ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openBooking(); } } : undefined} aria-label={openBooking ? notice.title + "، فتح الحجوزات" : undefined} className={`${styles.notificationCard} ${notice.unread ? styles.notificationCardUnread : ""} ${notice.kind === "pending" ? styles.notificationCardPending : ""}`}>
          <span className={styles.notificationTypeIcon} data-kind={notice.kind}><NoticeIcon kind={notice.kind} /></span>
          <span className={styles.notificationCardContent}>
            <span className={styles.notificationCardTop}><strong>{notice.title}</strong><time>{formatNoticeTime(notice.ageMinutes, notice.createdAt)}</time></span>
            <span className={styles.notificationBody}>{notice.body}</span>
            {notice.status && <span className={styles.pendingStatus}>{notice.status}</span>}
            {notice.kind === "rejected" && <span className={styles.notificationBooking} dir="ltr">رقم الحجز: {notice.ticket}</span>}
            {notice.reason && <span className={styles.notificationReason}>السبب: {notice.reason}</span>}
            {notice.unread && <span className={styles.markOneRead} role="button" tabIndex={0} onClick={(event) => { event.stopPropagation(); markRead(notice.id); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); markRead(notice.id); } }}>تعليم كمقروء</span>}
          </span>
        </article>;
        return notice.kind === "accepted" ? <div role="button" tabIndex={0} className={styles.notificationActionCard} key={notice.id} onClick={() => openAccepted(notice)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openAccepted(notice); } }} aria-label={notice.title + "، فتح التذكرة"}>{card}<span className={styles.notificationTicketHint}><Ticket aria-hidden="true" /> عرض التذكرة</span></div> : <div key={notice.id}>{card}</div>;
      })}
    </div> : <div className={styles.notificationsEmpty}><Bell aria-hidden="true" /><p>{tab === "unread" ? "لا توجد إشعارات غير مقروءة" : "لا توجد إشعارات مقروءة"}</p></div>}
    </ScreenState>
    </>}
  </main>;
}