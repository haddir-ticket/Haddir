"use client";

import { useResource, type ResourceStatus } from "@/lib/use-resource";
import ScreenState, { InlineState } from "@/components/ScreenState";
import BackToSite from "@/components/BackToSite";
import BroadcastComposer from "@/components/admin/BroadcastComposer";
import { useEffect, useMemo, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import {
  ArrowLeft, Menu, X, LayoutDashboard, Users, CalendarDays, GitBranch,
  ClipboardList, Wallet, Bell, Settings, History, ShieldCheck, LogOut,
  TrendingUp, AlertTriangle, Clock3, ChevronLeft, Activity,
} from "lucide-react";

const sections = [
  { id: "home", label: "الرئيسية", icon: LayoutDashboard },
  { id: "users-roles", label: "المستخدمون والأدوار", icon: Users },
  { id: "events", label: "الفعاليات", icon: CalendarDays },
  { id: "assignment", label: "الإسناد", icon: GitBranch },
  { id: "bookings", label: "الحجوزات", icon: ClipboardList },
  { id: "finance", label: "المالية", icon: Wallet },
  { id: "notifications", label: "الإشعارات", icon: Bell },
  { id: "settings", label: "الإعدادات", icon: Settings },
  { id: "audit", label: "السجل", icon: History },
  { id: "security", label: "الحماية", icon: ShieldCheck },
];

export default function AdminPage() {
  const [active, setActive] = useState("home");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { status } = useSession();
  const [permission, setPermission] = useState<"checking" | "allowed" | "denied">("checking");

  useEffect(() => {
    if (status !== "authenticated") return;
    let current = true;
    fetch("/api/admin/authorization")
      .then((response) => response.json())
      .then((result: { allowed?: boolean }) => {
        if (current) setPermission(result.allowed ? "allowed" : "denied");
      })
      .catch(() => {
        if (current) setPermission("denied");
      });
    return () => { current = false; };
  }, [status]);


  const eventsResource = useResource<{ startDate?: string }[]>("admin-events", async () => {
    const response = await fetch("/api/admin/events", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "ما عندك صلاحية لعرض بيانات اللوحة." : "تعذّر تحميل الفعاليات");
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }, { enabled: permission === "allowed" });

  const bookingsResource = useResource<{ id: string; event: string; name: string; status: string; amount?: number; bookedAt: string }[]>("admin-bookings", async () => {
    const response = await fetch("/api/admin/bookings", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "ما عندك صلاحية لعرض الحجوزات." : "تعذّر تحميل الحجوزات");
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }, { enabled: permission === "allowed" });

  const overviewStatus: ResourceStatus = eventsResource.status === "error" || bookingsResource.status === "error"
    ? "error"
    : eventsResource.status === "loading" || bookingsResource.status === "loading"
      ? "loading"
      : "ready";
  const overviewError = eventsResource.error || bookingsResource.error;
  const reloadOverview = () => { eventsResource.reload(); bookingsResource.reload(); };

  const overview = useMemo(() => {
    const eventList = eventsResource.data;
    const bookingList = bookingsResource.data;
    if (!eventList || !bookingList) return null;
    const now = Date.now();
    const week = now + 7 * 24 * 60 * 60 * 1000;
    const upcoming = eventList.filter((event) => {
      const at = event.startDate ? Date.parse(event.startDate) : NaN;
      return !Number.isNaN(at) && at >= now && at <= week;
    }).length;
    const confirmedList = bookingList.filter((booking) => booking.status === "confirmed");
    return {
      events: eventList.length,
      upcoming,
      bookings: bookingList.length,
      pending: bookingList.filter((booking) => booking.status === "pending").length,
      confirmed: confirmedList.length,
      revenue: confirmedList.reduce((total, booking) => total + Number(booking.amount || 0), 0),
      recent: bookingList.slice(0, 5).map((booking) => ({ id: booking.id, event: booking.event, name: booking.name, status: booking.status, at: booking.bookedAt })),
    };
  }, [eventsResource.data, bookingsResource.data]);

  useEffect(() => {
    const syncSection = () => setActive(window.location.hash.slice(1) || "home");
    syncSection();
    window.addEventListener("hashchange", syncSection);
    return () => window.removeEventListener("hashchange", syncSection);
  }, []);

  if (status === "loading" || (status === "authenticated" && permission === "checking")) {
    return <div className="adminPage" dir="rtl"><ScreenState status="loading" label="جارٍ التحقق من صلاحيتك…" /></div>;
  }
  if (status !== "authenticated" || permission !== "allowed") {
    return <main className="adminPage deniedScreen" dir="rtl"><header className="topbar"><span className="brandMark">ح</span><h1 className="topTitle">لوحة الإدارة</h1><BackToSite /></header><section className="placeholder deniedCard"><p>ما عندك صلاحية</p><div className="deniedActions"><button type="button" className="logout" onClick={() => signOut()}><LogOut size={18} />تسجيل الخروج</button></div></section><style jsx>{`.deniedScreen{display:flex;flex-direction:column;min-height:100vh;box-sizing:border-box}.deniedScreen .topbar{height:76px;display:flex;align-items:center;gap:14px;padding:0 20px;border-bottom:1px solid var(--border-subtle);background:var(--surface)}.deniedScreen .topTitle{font-size:18px;font-weight:700;margin:0;flex:1}.deniedScreen .brandMark{width:38px;height:38px;border-radius:13px;background:var(--gradient-brand);color:white;display:grid;place-items:center;font-weight:900;font-size:19px}.deniedCard{width:min(100% - 40px,420px);margin:auto;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:18px;text-align:center}.placeholder{padding:28px;border:1px solid var(--border-subtle);border-radius:22px;background:var(--surface);box-shadow:var(--glass-shadow)}.deniedCard p{margin:0;font-size:16px}.deniedActions{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px;width:100%}.logout{display:flex;align-items:center;gap:10px;height:44px;border:0;border-radius:14px;background:var(--favorite-red-soft-7);color:var(--favorite-red);font:inherit;font-size:13px;font-weight:700;cursor:pointer}.backToSite{display:flex;align-items:center;justify-content:center;gap:9px;min-height:44px;margin-bottom:8px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-primary);font:inherit;font-size:13px;font-weight:700;text-decoration:none}.deniedActions .logout{width:auto;padding:0 16px}.activityMore{display:flex;align-items:center;justify-content:center;gap:7px;color:var(--blue-bright);font-size:12px;font-weight:700;text-decoration:none}.deniedActions .activityMore{min-height:44px;padding:0 12px;margin:0}`}</style></main>;
  }

  const currentSection = sections.find((section) => section.id === active) ?? sections[0];
  const money=(value:number)=>`${value.toLocaleString("en-US")} ج.س`;

  return (
    <div className="adminPage" dir="rtl">
      <style jsx>{`
        .adminPage{min-height:100vh;background:var(--page-bg);color:var(--text-primary);font-family:inherit;padding:0 0 36px}
        .topbar{height:76px;display:flex;align-items:center;gap:16px;padding:0 28px;border-bottom:1px solid var(--border-subtle);background:var(--surface)}
        .backButton,.menuButton{width:42px;height:42px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-primary);display:grid;place-items:center;cursor:pointer}
        .topTitle{font-size:20px;font-weight:700;margin:0;flex:1}
        .roleChip{display:inline-flex;align-items:center;justify-content:center;padding:5px 11px;border-radius:999px;background:var(--blue-bright-13);color:var(--blue-bright);font-size:12px;font-weight:700;white-space:nowrap}
        .menuButton{display:none}
        .layout{display:flex;min-height:calc(100vh - 76px)}
        .rail{width:268px;flex:0 0 268px;border-left:1px solid var(--border-subtle);background:var(--surface);padding:20px 14px;display:flex;flex-direction:column}
        .brandBlock{display:flex;align-items:center;gap:10px;padding:8px 12px 20px;margin-bottom:8px}.brandMark{width:38px;height:38px;border-radius:13px;background:var(--gradient-brand);color:white;display:grid;place-items:center;font-weight:900;font-size:19px}.brandName{font-size:19px;font-weight:900}.statusDot{width:7px;height:7px;border-radius:50%;background:#16A34A;margin-right:2px}.brandStatus{font-size:11px;color:var(--text-muted)}
        .ownerCard{display:flex;align-items:center;gap:10px;padding:14px 12px;margin-bottom:18px;border:1px solid var(--border-subtle);border-radius:18px;background:var(--glass-bg)}
        .ownerAvatar{width:42px;height:42px;border-radius:14px;background:var(--gradient-brand);color:white;display:grid;place-items:center;font-weight:800;font-size:17px;flex-shrink:0}
        .ownerDetails{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}
        .ownerDetails strong{font-size:13px;font-weight:700}
        .ownerDetails span{font-size:11px;color:var(--text-muted)}
        .navigation{display:flex;flex-direction:column;gap:5px}
        .navLink{position:relative;display:flex;align-items:center;gap:12px;min-height:46px;padding:0 13px;border-radius:14px;text-decoration:none;color:var(--text-muted);font-size:13px;font-weight:600;transition:background .15s,color .15s}
        .navLink:hover{background:var(--navy-06);color:var(--text-primary)}
        .navLink.active{background:#172B4D;color:#FFFFFF}.navLink.active :global(svg){color:#FFFFFF}.navLink.active .navBadge{background:rgba(255,255,255,.18);color:#FFFFFF}.navLink.active .activeMark{display:none}
        .navLink span:nth-child(2){flex:1}
        .navBadge{min-width:25px;height:23px;border-radius:8px;padding:0 6px;background:var(--favorite-red-soft-12);color:var(--favorite-red);font-size:11px;display:grid;place-items:center;font-weight:800}
        .activeMark{position:absolute;right:0;top:11px;bottom:11px;width:3px;border-radius:4px;background:var(--blue-bright)}
        .railBottom{margin-top:auto;padding-top:16px}
        .logout{display:flex;align-items:center;gap:10px;width:100%;height:44px;padding:0 13px;border:0;border-radius:14px;background:var(--favorite-red-soft-7);color:var(--favorite-red);font:inherit;font-size:13px;font-weight:700;text-align:right}
        .content{flex:1;min-width:0;padding:30px clamp(18px,3vw,42px);max-width:1600px;margin:0 auto}
        .pageHeading{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:24px}
        .pageHeading h2{font-size:24px;font-weight:800;margin:0}
        .subheading{color:var(--text-muted);font-size:13px;margin:7px 0 0}
        .statsGrid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:16px;margin-bottom:30px}
        .statCard{background:var(--surface);border:1px solid var(--border-subtle);border-radius:22px;padding:21px 16px;min-height:142px;box-shadow:var(--glass-shadow)}
        .statLabel{display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:11px;color:var(--text-muted);font-weight:600;margin:0 0 15px}.statLabel :global(svg){width:16px;height:16px;flex-shrink:0;color:var(--blue-bright)}
        .statValue{font-size:30px;line-height:1.2;font-weight:800;letter-spacing:-.5px;margin:0}
        .statNote{display:block;font-size:11px;color:var(--text-muted);margin-top:10px;line-height:1.7}
        .statNote.warning{color:#B45309;font-weight:700}
        :global(:root[data-theme="dark"]) .statNote.warning{color:#F5B544}
        .salesCard{grid-column:span 2;background:var(--gradient-brand);border:0;color:white;position:relative;overflow:hidden;min-height:142px}
        .salesCard:after{content:"";position:absolute;width:170px;height:170px;border:1px solid var(--white-22);border-radius:50%;left:-45px;top:-85px;box-shadow:0 0 0 22px var(--white-05),0 0 0 44px var(--white-035)}
        .salesCard .statLabel,.salesCard .statNote{color:var(--white-75)}
        .salesCard .statValue{font-size:32px}
        .salesMeta{display:flex;align-items:center;gap:8px;font-size:12px;margin-top:11px;color:white}
        .salesMeta strong{font-weight:800}
        .sectionBlock{margin-top:30px}
        .sectionTitle{display:flex;align-items:center;gap:9px;margin:0 0 16px;font-size:18px;font-weight:800}
        .sectionTitle :global(svg){color:var(--blue-bright)}
        .alertsGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}
        .alertCard{display:flex;align-items:center;gap:13px;padding:17px 18px;border-radius:18px;background:var(--surface);border:1px solid var(--border-subtle);text-decoration:none;color:var(--text-primary);min-width:0;transition:transform .15s,border-color .15s}
        .alertCard:hover{transform:translateY(-2px);border-color:var(--blue-bright)}
        .alertIcon{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;flex-shrink:0;background:#FDF3D7;color:#B45309}
        :global(:root[data-theme="dark"]) .alertIcon{background:#3B2B12;color:#F5B544}
        .alertText{flex:1;min-width:0}
        .alertText strong{display:block;font-size:13px;line-height:1.6}
        .alertText span{display:block;color:var(--text-muted);font-size:11px;margin-top:5px}
        .alertArrow{color:var(--text-muted);flex-shrink:0}
        .activityHeader{display:grid;grid-template-columns:159px 3fr minmax(90px,auto);gap:13px;padding:12px 18px;background:var(--glass-bg);color:var(--text-muted);font-size:11px;font-weight:800;border-bottom:1px solid var(--border-subtle)}.activityHeader span:last-child{text-align:left}
        .activityList{background:var(--surface);border:1px solid var(--border-subtle);border-radius:22px;overflow:hidden}.activityMore{display:flex;align-items:center;justify-content:center;gap:7px;margin-top:13px;color:var(--blue-bright);font-size:12px;font-weight:700;text-decoration:none}
        .activityRow{display:flex;align-items:center;gap:13px;padding:14px 18px;border-bottom:1px solid var(--border-subtle)}
        .activityRow:last-child{border-bottom:0}
        .activityAvatar{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--blue-bright-13);color:var(--blue-bright);font-size:12px;font-weight:800;flex-shrink:0}
        .activityAction{flex:1;font-size:12px;font-weight:600;line-height:1.7}
        .activityUser{width:110px;font-size:11px;color:var(--text-muted);font-weight:600}.activityTime{font-size:11px;color:var(--text-muted);white-space:nowrap}
        .placeholder{padding:28px;border:1px solid var(--border-subtle);border-radius:22px;background:var(--surface);box-shadow:var(--glass-shadow)}
        .placeholder h3{font-size:19px;margin:0 0 10px;font-weight:800}
        .placeholder p{font-size:13px;color:var(--text-muted);margin:0;line-height:1.8}
        .mobileDrawer{display:none}.drawerScrim{display:none}
        @media(max-width:1050px){.statsGrid{grid-template-columns:repeat(3,minmax(0,1fr))}.salesCard{grid-column:span 2}}
        @media(max-width:760px){
          .statsGrid{grid-template-columns:repeat(2,minmax(0,1fr))}.mobileDrawer{display:flex}
          .topbar{height:66px;padding:0 16px;gap:12px}.topTitle{font-size:18px}.backButton{width:38px;height:38px}.menuButton{display:grid;width:38px;height:38px}
          .layout{min-height:calc(100vh - 66px)}.rail{display:none}.content{padding:23px 16px}
          .pageHeading h2{font-size:21px}.subheading{font-size:12px}
          .statsGrid{gap:11px}.statCard{padding:17px 15px;min-height:132px;border-radius:18px}.statValue{font-size:27px}.statLabel{font-size:12px;margin-bottom:13px}.statNote{font-size:10px}
          .salesCard .statValue{font-size:26px}.salesMeta{font-size:11px;flex-wrap:wrap}
          .alertsGrid{grid-template-columns:1fr}.alertCard{padding:14px}
          .activityHeader{display:none}.activityUser{display:none}.activityRow{padding:13px 12px;gap:10px}.activityTime{font-size:10px}.activityAction{font-size:11px}
          .drawerScrim{display:block;position:fixed;inset:0;z-index:40;background:var(--ticket-scrim);opacity:0;pointer-events:none;transition:opacity .2s}
          .drawerScrim.open{opacity:1;pointer-events:auto}
          .mobileDrawer{position:fixed;z-index:41;top:0;bottom:0;right:0;width:min(88vw,340px);padding:18px 14px;background:var(--surface);border-left:1px solid var(--border-subtle);display:flex;flex-direction:column;transform:translateX(105%);transition:transform .24s ease;box-shadow:var(--drawer-shadow);overflow:auto}
          .mobileDrawer.open{transform:translateX(0)}
          .drawerHeader{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;padding:0 4px}
          .drawerHeader strong{font-size:16px;font-weight:800}
          .drawerClose{width:36px;height:36px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--surface);color:var(--text-primary);display:grid;place-items:center}
          .mobileDrawer .ownerCard{margin-bottom:14px}
          .mobileDrawer .railBottom{margin-top:auto;padding-top:16px}
        }
        @media(prefers-reduced-motion:reduce){.navLink,.alertCard,.mobileDrawer,.drawerScrim{transition:none}}
      `}</style>

      <header className="topbar">
        <button type="button" className="backButton" onClick={() => { if (window.history.length > 1) window.history.back(); else window.location.href = "/"; }} aria-label="رجوع"><ArrowLeft size={20} /></button>
        <h1 className="topTitle">لوحة الإدارة</h1>
        <span className="roleChip">المالك</span>
        <button type="button" className="menuButton" aria-label="فتح القائمة" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}><Menu size={20} /></button>
        <BackToSite />
      </header>

      <div className="layout">
        <aside className="rail" aria-label="التنقل الجانبي">
          <div className="brandBlock"><span className="brandMark">ح</span><span className="brandName">حاضر</span><span className="statusDot" /><span className="brandStatus">لوحة الإدارة</span></div>
          <nav className="navigation" aria-label="أقسام لوحة الإدارة">{sections.map(({ id, label, icon: Icon }) => (
            <a key={id} href={id === "bookings" ? "/admin/bookings" : id === "finance" ? "/admin/finance" : id === "events" ? "/admin/events" : id === "home" ? "/admin" : id === "users-roles" ? "/admin/users" : id === "assignment" ? "/admin/assignment" : `/admin#${id}`} className={active === id ? "navLink active" : "navLink"} aria-current={active === id ? "page" : undefined} onClick={() => { setActive(id); setDrawerOpen(false); }}>
              <Icon size={19} strokeWidth={1.8} /><span>{label}</span>{id === "bookings" && overview && overview.pending > 0 ? <span className="navBadge">{overview.pending}</span> : null}{active === id && <span className="activeMark" />}
            </a>))}</nav>
          <div className="railBottom"><div className="ownerCard"><div className="ownerAvatar">أط</div><div className="ownerDetails"><strong>أحمد الطيب</strong><span>المالك</span></div></div><button type="button" className="logout" onClick={() => signOut()}><LogOut size={18} />تسجيل الخروج</button></div>
        </aside>

        <main className="content">
          {active === "home" ? <>
            <div className="pageHeading"><div><h2>الرئيسية</h2><p className="subheading">نظرة عامة على منصة حاضر</p></div><span className="roleChip"><Activity size={14} /> ملخص المنصة</span></div>
            <section className="statsGrid" aria-label="مؤشرات المنصة">{overviewStatus !== "ready" ? (
              <article className="statCard" style={{ gridColumn: "1 / -1" }}>
                <InlineState status={overviewStatus} error={overviewError} onRetry={reloadOverview} label="جارٍ تحميل أرقام المنصة…" />
              </article>
            ) : (
              <>

              <article className="statCard"><p className="statLabel"><CalendarDays />الفعاليات</p><p className="statValue">{overview ? overview.events : "—"}</p><span className="statNote">كل الفعاليات في قاعدة البيانات</span></article>
              <article className="statCard"><p className="statLabel"><Clock3 />القادمة خلال 7 أيام</p><p className="statValue">{overview ? overview.upcoming : "—"}</p><span className="statNote">فعاليات على وشك البدء</span></article>
              <article className="statCard"><p className="statLabel"><ClipboardList />الحجوزات المؤكدة</p><p className="statValue">{overview ? overview.confirmed : "—"}</p><span className="statNote">من أصل {overview ? overview.bookings : 0} حجزاً</span></article>
              <article className="statCard"><p className="statLabel"><Clock3 />الحجوزات المعلقة</p><p className="statValue">{overview ? overview.pending : "—"}</p><span className={overview && overview.pending ? "statNote warning" : "statNote"}>{overview && overview.pending ? "بانتظار المراجعة" : "لا شيء بانتظار المراجعة"}</span></article>
              <article className="statCard salesCard"><p className="statLabel"><Wallet />مبيعات الحجوزات المؤكدة</p><p className="statValue">{overview ? money(overview.revenue) : "—"}</p><div className="salesMeta"><TrendingUp size={15} /><span>مجموع المبالغ المقبولة</span><strong>{overview ? `${overview.confirmed} حجزاً` : "—"}</strong></div></article>
                          </>
            )}
</section>

            <section className="sectionBlock">
              <h3 className="sectionTitle"><AlertTriangle size={19} />التنبيهات</h3>
              {overview && overview.pending > 0 ? <div className="alertsGrid"><a className="alertCard" href="/admin/bookings"><span className="alertIcon"><Clock3 size={19} /></span><span className="alertText"><strong>{overview.pending} حجز بانتظار المراجعة</strong><span>المعالجة من صفحة الحجوزات</span></span><ChevronLeft size={18} className="alertArrow" /></a></div> : null}
              {overview && overview.pending === 0 && overview.events === 0 ? <div className="alertsGrid"><a className="alertCard" href="/admin/events"><span className="alertIcon"><CalendarDays size={19} /></span><span className="alertText"><strong>ما في فعاليات بعد</strong><span>أضف أول فعالية من صفحة الفعاليات</span></span><ChevronLeft size={18} className="alertArrow" /></a></div> : null}
              {overview && overview.pending === 0 && overview.events > 0 ? <p className="statNote">لا توجد تنبيهات.</p> : null}
            </section>

            <section className="sectionBlock">
              <h3 className="sectionTitle"><History size={19} />آخر الحجوزات</h3>
              {overview && overview.recent.length ? <div className="activityList">
                <div className="activityHeader"><span>العميل</span><span>الحجز</span><span>الوقت</span></div>
                {overview.recent.map((row) => <div className="activityRow" key={row.id}><span className="activityAvatar">{row.name.slice(0, 1)}</span><span className="activityUser">{row.name}</span><span className="activityAction">{row.id} · {row.event}</span><time className="activityTime">{row.at}</time></div>)}
              </div> : (overviewStatus === "ready" ? <p className="statNote">ما في حجوزات بعد.</p> : null)}
              <a className="activityMore" href="/admin/bookings">كل الحجوزات <ChevronLeft size={16} /></a>
            </section>
          </> : <div className="pageHeading"><h2>{currentSection.label}</h2><span className="roleChip">المالك</span></div>}
          {active === "notifications" && <BroadcastComposer />}
          {active !== "home" && active !== "notifications" && <section className="placeholder"><p>هذا القسم قيد التجهيز.</p></section>}
        </main>
      </div>

      <div className={drawerOpen ? "drawerScrim open" : "drawerScrim"} onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <aside className={drawerOpen ? "mobileDrawer open" : "mobileDrawer"} aria-label="قائمة الإدارة" aria-hidden={!drawerOpen}>
        <div className="brandBlock"><span className="brandMark">ح</span><span className="brandName">حاضر</span><span className="statusDot" /></div>
        <div className="drawerHeader"><strong>لوحة الإدارة</strong><button type="button" className="drawerClose" onClick={() => setDrawerOpen(false)} aria-label="إغلاق القائمة"><X size={19} /></button></div>
        <div className="ownerCard"><div className="ownerAvatar">أط</div><div className="ownerDetails"><strong>أحمد الطيب</strong><span>المالك</span></div></div>
        <nav className="navigation" aria-label="أقسام لوحة الإدارة">{sections.map(({ id, label, icon: Icon }) => (
          <a key={id} href={id === "bookings" ? "/admin/bookings" : id === "finance" ? "/admin/finance" : id === "events" ? "/admin/events" : id === "home" ? "/admin" : id === "users-roles" ? "/admin/users" : id === "assignment" ? "/admin/assignment" : `/admin#${id}`} className={active === id ? "navLink active" : "navLink"} aria-current={active === id ? "page" : undefined} onClick={() => { setActive(id); setDrawerOpen(false); }}>
            <Icon size={19} strokeWidth={1.8} /><span>{label}</span>{id === "bookings" && overview && overview.pending > 0 ? <span className="navBadge">{overview.pending}</span> : null}{active === id && <span className="activeMark" />}
          </a>))}</nav>
        <div className="railBottom"><button type="button" className="logout" onClick={() => signOut()}><LogOut size={18} />تسجيل الخروج</button></div>
      </aside>
    </div>
  );
}