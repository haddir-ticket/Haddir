"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Search, UserCog, X } from "lucide-react";

import AdminAccessGate from "@/components/AdminAccessGate";
import DashboardHeader from "@/components/DashboardHeader";
import { number } from "@/lib/format";
import { ROLE_LABELS, USER_ROLES, canChangeRole, type UserRole } from "@/lib/roles";

type UserRow = { email: string; name: string | null; role: UserRole; phone: string | null; assignedCount: number; assignedEvents: string[] };
type Payload = { users: UserRow[]; total: number; page: number; perPage: number; pages: number; actorRole: UserRole };
type EventRow = { id: string; title: string; date: string };

const ROLE_FILTERS: { id: UserRole | "all"; label: string }[] = [
  { id: "all", label: "الكل" },
  { id: "organizer", label: "منظّم" },
  { id: "event_supervisor", label: "مشرف فعالية" },
  { id: "admin_supervisor", label: "مشرف إداري" },
  { id: "advertiser", label: "معلن" },
];

/** Roles that are tied to an event when they are set. */
const NEEDS_EVENT: UserRole[] = ["organizer", "event_supervisor", "admin_supervisor", "advertiser"];

const STYLES = `
.users{min-height:100vh;background:var(--page-bg);color:var(--text-primary);padding-bottom:40px}
.top{height:76px;display:flex;align-items:center;gap:14px;padding:0 28px;background:var(--surface);border-bottom:1px solid var(--border-subtle)}
.top h1{font-size:20px;margin:0;flex:1;font-weight:800}
.actor{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:var(--blue-bright);background:var(--blue-bright-13);border-radius:99px;padding:7px 11px}
.content{max-width:1080px;margin:auto;padding:28px}
.toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:14px}
.search{flex:1;min-width:220px;display:flex;align-items:center;gap:9px;height:46px;padding:0 13px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-muted)}
.search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--text-primary);font:inherit;font-size:13px}
.clear{width:26px;height:26px;display:grid;place-items:center;border:0;border-radius:8px;background:var(--glass-bg);color:var(--text-muted)}
.chips{display:flex;flex-wrap:wrap;gap:7px}
.chip{height:34px;padding:0 13px;border:1px solid var(--border-subtle);border-radius:999px;background:var(--surface);color:var(--text-muted);font:inherit;font-size:11px;font-weight:700}
.chip.on{background:var(--blue-bright);border-color:var(--blue-bright);color:var(--light-white)}
.meta{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;font-size:11px;color:var(--text-muted)}
.table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--border-subtle);border-radius:18px;overflow:hidden}
.table th{text-align:right;font-size:11px;font-weight:800;color:var(--text-muted);padding:12px 14px;background:var(--glass-bg);border-bottom:1px solid var(--border-subtle);white-space:nowrap}
.table td{padding:12px 14px;border-bottom:1px solid var(--border-subtle);font-size:12px;vertical-align:middle}
.table tr:last-child td{border-bottom:0}
.who{display:flex;flex-direction:column;gap:3px;min-width:0}
.who strong{font-size:12.5px}
.who small{font-size:10px;color:var(--text-muted)}
.phone{font-variant-numeric:tabular-nums;white-space:nowrap}
.muted{color:var(--text-muted);font-size:11px}
.roleTag{display:inline-block;font-size:10px;font-weight:800;padding:5px 9px;border-radius:8px;background:var(--glass-bg);color:var(--text-muted);white-space:nowrap}
.roleTag.owner,.roleTag.admin_supervisor{background:var(--blue-bright-13);color:var(--blue-bright)}
.rowActions{display:flex;gap:7px;flex-wrap:wrap}
.assignBtn{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--page-bg);color:var(--text-primary);font:inherit;font-size:11px;font-weight:800;white-space:nowrap}
.assignBtn:disabled{opacity:.45}
.pager{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px}
.pager button{width:38px;height:38px;display:grid;place-items:center;border:1px solid var(--border-subtle);border-radius:11px;background:var(--surface);color:var(--text-primary)}
.pager button:disabled{opacity:.4}
.pager span{font-size:12px;color:var(--text-muted)}
.empty{padding:26px;text-align:center;color:var(--text-muted);font-size:12px}
.foot{margin-top:16px;font-size:11px;color:var(--text-muted);line-height:1.9}
.notice{margin:0 0 12px;padding:10px 13px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--surface);font-size:12px;color:var(--text-muted)}
.backdrop{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:20px;background:var(--ticket-scrim)}
.modal{width:min(560px,100%);max-height:88vh;overflow:auto;padding:22px;border:1px solid var(--border-subtle);border-radius:22px;background:var(--surface);box-shadow:var(--drawer-shadow)}
.modalHead{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px}
.modalHead h2{font-size:17px;margin:0}
.modalHead button{width:34px;height:34px;display:grid;place-items:center;border:1px solid var(--border-subtle);border-radius:11px;background:var(--page-bg);color:var(--text-primary)}
.modalSub{margin:0 0 16px;font-size:11px;color:var(--text-muted);line-height:1.8}
.field{display:flex;flex-direction:column;gap:7px;margin-bottom:14px}
.field span{font-size:11px;font-weight:700;color:var(--text-muted)}
.field select,.field input{height:42px;padding:0 11px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--page-bg);color:var(--text-primary);font:inherit;font-size:12px}
.events{display:flex;flex-direction:column;gap:7px;max-height:220px;overflow:auto;margin-top:8px}
.eventRow{display:flex;align-items:center;gap:9px;padding:9px 11px;border:1px solid var(--border-subtle);border-radius:11px;background:var(--page-bg);font:inherit;text-align:right;color:var(--text-primary);font-size:11.5px}
.eventRow.on{border-color:var(--blue-bright);background:var(--blue-bright-13)}
.eventRow small{margin-inline-start:auto;color:var(--text-muted);font-size:10px}
.actions{display:flex;gap:9px;margin-top:18px}
.save{flex:1;height:46px;border:0;border-radius:13px;background:var(--blue-bright);color:var(--light-white);font:inherit;font-size:13px;font-weight:800}
.save:disabled{opacity:.5}
.cancel{min-width:96px;height:46px;border:1px solid var(--border-subtle);border-radius:13px;background:var(--page-bg);color:var(--text-primary);font:inherit;font-size:12px;font-weight:800}
.cards{display:none;flex-direction:column;gap:10px}
.card{padding:14px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface);display:flex;flex-direction:column;gap:8px}
.cardTop{display:flex;align-items:center;gap:8px}
.cardTop strong{flex:1;font-size:14px;min-width:0;overflow-wrap:anywhere}
.cardLine{font-size:12px;color:var(--text-muted);overflow-wrap:anywhere}
.cardAssign{font-size:11px;color:var(--text-muted);line-height:1.7}
.card .rowActions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.card .assignBtn{width:100%;height:44px;justify-content:center;font-size:12px}
.cardEmpty{padding:22px;text-align:center;color:var(--text-muted);font-size:12px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface)}
@media(max-width:900px){
  .top{padding:0 15px;height:64px}
  .top h1{font-size:17px}
  .content{padding:16px 14px 28px}
  .table{display:none}
  .cards{display:flex}
  .toolbar{flex-direction:column;align-items:stretch;gap:9px}
  .search{width:100%;height:48px}
  .chips{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:2px;gap:6px;scrollbar-width:none}
  .chips::-webkit-scrollbar{display:none}
  .chip{height:38px;padding:0 10px;flex:0 0 auto;font-size:11px}
  .meta{font-size:11px}
  .pager{gap:14px;margin-top:18px}
  .pager button{width:52px;height:52px;border-radius:14px}
  .pager span{font-size:13px}
  .backdrop{align-items:flex-end;padding:0}
  .modal{width:100%;max-width:none;max-height:92vh;border-radius:22px 22px 0 0;padding:20px 16px calc(20px + env(safe-area-inset-bottom))}
  .modal::before{content:"";display:block;width:44px;height:4px;margin:0 auto 12px;border-radius:99px;background:var(--border-subtle)}
  .field select{height:48px;font-size:13px}
  .eventRow{padding:12px 13px;font-size:12px}
  .save,.cancel{height:50px}
}
`;

function assignmentLabel(row: UserRow) {
  if (!row.assignedCount) return "ما في فعالية مسندة";
  const shown = row.assignedEvents.join("، ");
  const extra = row.assignedCount > row.assignedEvents.length ? ` +${row.assignedCount - row.assignedEvents.length}` : "";
  return `الإسناد: ${shown}${extra}`;
}

function UsersTable() {
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "all">("all");
  const [page, setPage] = useState(1);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState<UserRow | null>(null);
  const [nameTarget, setNameTarget] = useState<UserRow | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  // The typed term is debounced; the query it produces is what the server sees.
  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(term.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [term]);

  const load = useCallback(async () => {
    const current = ++requestId.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (query) params.set("q", query);
      if (roleFilter !== "all") params.set("role", roleFilter);
      const response = await fetch(`/api/admin/users?${params.toString()}`, { cache: "no-store" });
      if (current !== requestId.current) return;
      if (!response.ok) {
        setError(response.status === 403 ? "ما عندك صلاحية" : "تعذر تحميل المستخدمين");
        return;
      }
      setError("");
      setPayload((await response.json()) as Payload);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [page, query, roleFilter]);

  useEffect(() => { void load(); }, [load]);

  return (
    <main className="users" dir="rtl">
      <style jsx>{STYLES}</style>
      <DashboardHeader title="المستخدمون والأدوار" active="users" />
      <div className="content">
        <div className="toolbar">
          <label className="search">
            <Search size={17} />
            <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="ابحث بالاسم أو البريد أو رقم الهاتف" aria-label="بحث المستخدمين" />
            {term ? <button type="button" className="clear" aria-label="مسح البحث" onClick={() => setTerm("")}><X size={14} /></button> : null}
          </label>
          <div className="chips" role="group" aria-label="تصفية بالدور">
            {ROLE_FILTERS.map((filter) => (
              <button type="button" key={filter.id} className={roleFilter === filter.id ? "chip on" : "chip"} aria-pressed={roleFilter === filter.id} onClick={() => { setRoleFilter(filter.id); setPage(1); }}>{filter.label}</button>
            ))}
          </div>
        </div>

        {error ? <p className="notice">{error}</p> : null}
        {notice ? <p className="notice">{notice}</p> : null}

        <div className="meta">
          <span>{payload ? `${number(payload.total)} حساب` : "…"}{query ? ` · بحث: ${query}` : ""}</span>
          <span>{payload ? `صفحة ${payload.page} من ${payload.pages}` : ""}</span>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>الاسم</th>
              <th>الهاتف</th>
              <th>البريد</th>
              <th>الدور</th>
              <th>الإسناد</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {payload?.users.length ? payload.users.map((row) => {
              const locked = !canChangeRole(payload.actorRole, row.role, row.role);
              return (
                <tr key={row.email}>
                  <td><div className="who"><strong>{row.name || "بلا اسم"}</strong>{row.name ? null : <small>الاسم غير مسجّل</small>}</div></td>
                  <td className="phone" dir="ltr">{row.phone || <span className="muted">—</span>}</td>
                  <td dir="ltr"><span className="muted">{row.email}</span></td>
                  <td><span className={"roleTag " + row.role}>{ROLE_LABELS[row.role]}</span></td>
                  <td>{row.assignedCount ? <span className="muted">{row.assignedEvents.join("، ")}{row.assignedCount > row.assignedEvents.length ? ` +${row.assignedCount - row.assignedEvents.length}` : ""}</span> : <span className="muted">—</span>}</td>
                  <td>
                    <div className="rowActions">
                      <button type="button" className="assignBtn" disabled={locked} onClick={() => { setNotice(""); setTarget(row); }} title={locked ? "دور المالك محمي من المشرف الاداري" : undefined}>
                        <UserCog size={14} /> تعيين دور
                      </button>
                      <button type="button" className="assignBtn" onClick={() => { setNotice(""); setNameTarget(row); }}>
                        <Pencil size={14} /> تعديل الاسم
                      </button>
                    </div>
                  </td>
                </tr>
              );
            }) : (
              <tr><td colSpan={6}>{loading ? <p className="empty">جارٍ التحميل…</p> : <p className="empty">ما في حساب يطابق البحث.</p>}</td></tr>
            )}
          </tbody>
        </table>

        <div className="cards">
          {payload?.users.length ? payload.users.map((row) => {
            const locked = !canChangeRole(payload.actorRole, row.role, row.role);
            return (
              <article className="card" key={row.email}>
                <div className="cardTop">
                  <strong>{row.name || "بلا اسم"}</strong>
                  <span className={"roleTag " + row.role}>{ROLE_LABELS[row.role]}</span>
                </div>
                <div className="cardLine" dir="ltr">{row.phone || "—"}</div>
                <div className="cardLine" dir="ltr">{row.email}</div>
                <div className="cardAssign">{assignmentLabel(row)}</div>
                <div className="rowActions">
                  <button type="button" className="assignBtn" disabled={locked} onClick={() => { setNotice(""); setTarget(row); }}>
                    <UserCog size={15} /> تعيين دور
                  </button>
                  <button type="button" className="assignBtn" onClick={() => { setNotice(""); setNameTarget(row); }}>
                    <Pencil size={15} /> تعديل الاسم
                  </button>
                </div>
              </article>
            );
          }) : <p className="cardEmpty">{loading ? "جارٍ التحميل…" : "ما في حساب يطابق البحث."}</p>}
        </div>

        <div className="pager">
          <button type="button" aria-label="الصفحة السابقة" disabled={!payload || payload.page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronRight size={18} /></button>
          <span>{payload ? `${payload.page} / ${payload.pages}` : ""}</span>
          <button type="button" aria-label="الصفحة التالية" disabled={!payload || payload.page >= payload.pages} onClick={() => setPage((value) => value + 1)}><ChevronLeft size={18} /></button>
        </div>

        <p className="foot">
          البحث والتصفية يجريان على كل الحسابات في قاعدة البيانات، لا على الصفحة المعروضة فقط، والبحث يبقى مع تغيير الصفحة.
          تعيين الدور يفتح نافذة واحدة تختار فيها الدور والفعالية معاً.
        </p>
      </div>

      {nameTarget ? (
        <NameModal
          user={nameTarget}
          onClose={() => setNameTarget(null)}
          onSaved={async (message) => { setNameTarget(null); setNotice(message); await load(); }}
        />
      ) : null}

      {target && payload ? (
        <RoleModal
          user={target}
          actorRole={payload.actorRole}
          onClose={() => setTarget(null)}
          onSaved={async (message) => { setTarget(null); setNotice(message); await load(); }}
        />
      ) : null}
    </main>
  );
}

function RoleModal({ user, actorRole, onClose, onSaved }: { user: UserRow; actorRole: UserRole; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const [role, setRole] = useState<UserRole>(user.role);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [eventQuery, setEventQuery] = useState("");
  const [eventId, setEventId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const needsEvent = NEEDS_EVENT.includes(role);

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    setEventsError("");
    try {
      const response = await fetch("/api/admin/assignments", { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 403 ? "ما عندك صلاحية" : "تعذّر تحميل الفعاليات");
      const data = (await response.json()) as { events?: EventRow[] };
      setEvents(data.events ?? []);
    } catch (caught) {
      setEvents([]);
      setEventsError(caught instanceof Error ? caught.message : "تعذّر تحميل الفعاليات");
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => { void loadEvents(); }, [loadEvents]);

  const matches = useMemo(() => {
    const query = eventQuery.trim().toLowerCase();
    const list = query ? events.filter((event) => `${event.title} ${event.date}`.toLowerCase().includes(query)) : events;
    return list.slice(0, 8);
  }, [events, eventQuery]);

  const save = async () => {
    if (busy) return;
    if (needsEvent && !eventId) { setError("اختر الفعالية لهذا الدور"); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, role, eventId: needsEvent ? eventId : undefined }),
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "تعذّر الحفظ");
      await onSaved(`تم تعيين ${user.name || user.email} كـ${ROLE_LABELS[role]}${needsEvent ? " وإسناده للفعالية" : ""}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  const roleOptions = USER_ROLES.filter((option) => canChangeRole(actorRole, user.role, option));

  return (
    <div className="backdrop" onClick={onClose}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="role-modal-title" onClick={(event) => event.stopPropagation()}>
        <div className="modalHead">
          <h2 id="role-modal-title">تعيين دور</h2>
          <button type="button" aria-label="إغلاق" onClick={onClose}><X size={16} /></button>
        </div>
        <p className="modalSub">{user.name || "بلا اسم"} · <span dir="ltr">{user.email}</span></p>

        <label className="field">
          <span>الدور</span>
          <select value={role} onChange={(event) => setRole(event.target.value as UserRole)} aria-label="الدور">
            {roleOptions.map((option) => <option key={option} value={option}>{ROLE_LABELS[option]}</option>)}
          </select>
        </label>

        {needsEvent ? (
          <div className="field">
            <span>الفعالية (إلزامية لهذا الدور)</span>
            <label className="search">
              <Search size={16} />
              <input value={eventQuery} onChange={(event) => setEventQuery(event.target.value)} placeholder="ابحث باسم الفعالية" aria-label="بحث الفعاليات" />
            </label>
            <div className="events">
              {eventsLoading ? (
                <p className="muted">جارٍ تحميل الفعاليات…</p>
              ) : eventsError ? (
                <p className="muted">
                  {eventsError}{" "}
                  <button type="button" className="cancel" style={{ minWidth: 0, height: 34, padding: "0 11px", fontSize: 11, marginInlineStart: 8 }} onClick={() => void loadEvents()}>إعادة المحاولة</button>
                </p>
              ) : matches.length ? matches.map((event) => (
                <button type="button" key={event.id} className={eventId === event.id ? "eventRow on" : "eventRow"} onClick={() => setEventId(event.id)}>
                  <span>{event.title}</span><small>{event.date}</small>
                </button>
              )) : (
                <p className="muted">{eventQuery.trim() ? `ما في فعالية مطابقة لـ«${eventQuery.trim()}».` : "ما في فعاليات في الموقع بعد."}</p>
              )}
            </div>
          </div>
        ) : (
          <p className="muted">هذا الدور لا يحتاج فعالية: {ROLE_LABELS[role]} يرى كل الفعاليات.</p>
        )}

        {error ? <p className="notice">{error}</p> : null}

        <div className="actions">
          <button type="button" className="save" disabled={busy || (needsEvent && !eventId)} onClick={() => void save()}>حفظ</button>
          <button type="button" className="cancel" onClick={onClose}>إلغاء</button>
        </div>
      </section>
    </div>
  );
}

export default function UsersAndRolesPage() {
  return (
    <AdminAccessGate>
      <UsersTable />
    </AdminAccessGate>
  );
}

function NameModal({ user, onClose, onSaved }: { user: UserRow; onClose: () => void; onSaved: (message: string) => Promise<void> }) {
  const [value, setValue] = useState(user.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    if (busy) return;
    const clean = value.replace(/\s+/g, " ").trim();
    if (!clean) { setError("اكتب الاسم أولاً"); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, fullName: clean }),
      });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "تعذّر حفظ الاسم");
      await onSaved(`تم حفظ الاسم: ${clean}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر حفظ الاسم");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="backdrop" onClick={onClose}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="name-modal-title" onClick={(event) => event.stopPropagation()}>
        <div className="modalHead">
          <h2 id="name-modal-title">تعديل الاسم</h2>
          <button type="button" aria-label="إغلاق" onClick={onClose}><X size={16} /></button>
        </div>
        <p className="modalSub"><span dir="ltr">{user.email}</span></p>

        <label className="field">
          <span>الاسم كما يظهر في اللوحة</span>
          <input value={value} onChange={(event) => setValue(event.target.value)} placeholder="اكتب اسم الشخص" maxLength={80} aria-label="اسم المستخدم" autoFocus />
        </label>

        {error ? <p className="notice">{error}</p> : null}

        <div className="actions">
          <button type="button" className="save" disabled={busy} onClick={() => void save()}>{busy ? "جارٍ الحفظ…" : "حفظ"}</button>
          <button type="button" className="cancel" onClick={onClose}>إلغاء</button>
        </div>
      </section>
    </div>
  );
}
