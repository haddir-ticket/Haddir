"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, GitBranch, Trash2, UserRoundPlus } from "lucide-react";
import BackToSite from "@/components/BackToSite";

import AdminAccessGate from "@/components/AdminAccessGate";
import { ROLE_LABELS, isUserRole } from "@/lib/roles";

type EventRow = { id: string; title: string; date: string };
type MemberRow = { email: string; name: string; role: string };
type Assignment = { id: string; eventId: string; eventTitle: string; eventDate: string; organizerEmail: string; organizerName: string; memberRole?: string | null };
type Payload = { events: EventRow[]; members: MemberRow[]; assignments: Assignment[] };

const STYLES = `
.assign{min-height:100vh;background:var(--page-bg);color:var(--text-primary);padding-bottom:40px}
.top{height:76px;display:flex;align-items:center;gap:14px;padding:0 28px;background:var(--surface);border-bottom:1px solid var(--border-subtle)}
.top h1{font-size:20px;margin:0;flex:1;font-weight:800}
.iconBtn{width:42px;height:42px;display:grid;place-items:center;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-primary);text-decoration:none}
.content{max-width:900px;margin:auto;padding:28px}
.picker{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:end;padding:16px;border:1px solid var(--border-subtle);border-radius:18px;background:var(--surface);margin-bottom:20px}
.field{display:flex;flex-direction:column;gap:7px;min-width:0}
.field span{font-size:11px;font-weight:700;color:var(--text-muted)}
.field select{height:42px;padding:0 11px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--page-bg);color:var(--text-primary);font:inherit;font-size:12px;min-width:0}
.add{display:flex;align-items:center;justify-content:center;gap:8px;height:42px;padding:0 16px;border:0;border-radius:12px;background:var(--blue-bright);color:#fff;font:inherit;font-size:12px;font-weight:800;white-space:nowrap}
.add:disabled{opacity:.45}
.notice{margin:0 0 14px;padding:10px 13px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--surface);font-size:12px;color:var(--text-muted)}
.state{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-muted)}
.list{display:flex;flex-direction:column;gap:10px}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;padding:14px 16px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface)}
.who{display:flex;flex-direction:column;gap:4px;min-width:0}
.who strong{font-size:13px}
.who small{font-size:11px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis}
.remove{width:40px;height:40px;display:grid;place-items:center;border:1px solid var(--border-subtle);border-radius:12px;background:var(--favorite-red-soft-7);color:var(--favorite-red)}
.remove:disabled{opacity:.45}
.empty{padding:22px;border:1px dashed var(--border-subtle);border-radius:16px;font-size:12px;color:var(--text-muted);line-height:1.9}
.foot{margin-top:18px;font-size:11px;color:var(--text-muted);line-height:1.9}
@media(max-width:620px){.top{padding:0 15px}.content{padding:18px 14px}.picker{grid-template-columns:1fr}.add{width:100%}}
`;

function AssignmentScreen() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [eventId, setEventId] = useState("");
  const [organizerEmail, setOrganizerEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/assignments", { cache: "no-store" });
    if (!response.ok) {
      setError(response.status === 403 ? "ما عندك صلاحية" : "تعذّر تحميل الإسناد");
      return;
    }
    setError("");
    setPayload((await response.json()) as Payload);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const assign = async () => {
    if (!eventId || !organizerEmail || busy) return;
    setBusy("add");
    setNotice("");
    try {
      const response = await fetch("/api/admin/assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, organizerEmail }),
      });
      const result = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error || "تعذّر حفظ الإسناد");
      await load();
      setNotice("تم الإسناد.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "تعذّر حفظ الإسناد");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (assignment: Assignment) => {
    setBusy(assignment.id);
    setNotice("");
    try {
      const response = await fetch(`/api/admin/assignments?id=${encodeURIComponent(assignment.id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("تعذّر حذف الإسناد");
      await load();
      setNotice("تم الحذف.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "تعذّر حذف الإسناد");
    } finally {
      setBusy(null);
    }
  };

  const assignments = payload?.assignments ?? [];

  return (
    <main className="assign" dir="rtl">
      <style jsx>{STYLES}</style>
      <header className="top">
        <Link className="iconBtn" href="/admin" aria-label="رجوع"><ArrowLeft size={20} /></Link>
        <h1>الإسناد</h1>
      <BackToSite /></header>
      <div className="content">
        {error ? <p className="notice">{error}</p> : null}
        {!payload && !error ? <p className="state"><GitBranch size={16} /> جارٍ تحميل الإسناد…</p> : null}
        {payload ? (
          <>
            <section className="picker">
              <label className="field">
                <span>الفعالية</span>
                <select value={eventId} onChange={(event) => setEventId(event.target.value)} aria-label="الفعالية">
                  <option value="">اختر فعالية</option>
                  {payload.events.map((event) => <option key={event.id} value={event.id}>{event.title}{event.date ? ` — ${event.date}` : ""}</option>)}
                </select>
              </label>
              <label className="field">
                <span>الحساب</span>
                <select value={organizerEmail} onChange={(event) => setOrganizerEmail(event.target.value)} aria-label="الحساب">
                  <option value="">اختر حساباً</option>
                  {payload.members.map((member) => <option key={member.email} value={member.email}>{member.name} — {isUserRole(member.role) ? ROLE_LABELS[member.role] : member.role}</option>)}
                </select>
              </label>
              <button type="button" className="add" disabled={!eventId || !organizerEmail || busy === "add"} onClick={() => void assign()}>
                <UserRoundPlus size={17} /> إسناد
              </button>
            </section>
            {notice ? <p className="notice">{notice}</p> : null}
            {!payload.members.length ? <p className="notice">ما في حسابات بأدوار قابلة للإسناد بعد. غيّر دور حساب من صفحة المستخدمين والأدوار أولاً.</p> : null}
            {assignments.length ? (
              <div className="list">
                {assignments.map((assignment) => (
                  <article className="row" key={assignment.id}>
                    <div className="who">
                      <strong>{assignment.organizerName}</strong>
                      {assignment.memberRole && isUserRole(assignment.memberRole) ? <small>الدور: {ROLE_LABELS[assignment.memberRole]}</small> : null}
                      <small dir="ltr">{assignment.organizerEmail}</small>
                      <small>{assignment.eventTitle}{assignment.eventDate ? ` · ${assignment.eventDate}` : ""}</small>
                    </div>
                    <button type="button" className="remove" aria-label={`إلغاء إسناد ${assignment.organizerEmail} من ${assignment.eventTitle}`} disabled={busy === assignment.id} onClick={() => void remove(assignment)}>
                      <Trash2 size={17} />
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <p className="empty">ما في إسناد بعد. اختر فعالية ومنظّماً واضغط إسناد، ويظهر عند المنظّم في شاشة مسح التذاكر.</p>
            )}
            <p className="foot">
              المنظّم ومشرف الفعالية يفتحون البوابة على الفعاليات المسندة لهم فقط، والمسح يرفض أي تذكرة لفعالية غير مسندة لهم. المعلن يرى بيانات الفعاليات المسندة له فقط. المالك والمشرف الاداري يرون كل الفعاليات، والإسناد لهم للتسجيل فقط.
            </p>
          </>
        ) : null}
      </div>
    </main>
  );
}

export default function AssignmentPage() {
  return (
    <AdminAccessGate>
      <AssignmentScreen />
    </AdminAccessGate>
  );
}
