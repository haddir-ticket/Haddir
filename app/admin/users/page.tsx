"use client";

import { useCallback, useEffect, useState } from "react";
import { InlineState } from "@/components/ScreenState";
import { ArrowLeft, ShieldCheck } from "lucide-react";

import AdminAccessGate from "@/components/AdminAccessGate";
import { ROLE_LABELS, USER_ROLES, canChangeRole, type UserRole } from "@/lib/roles";

type UserRow = { email: string; name: string | null; role: UserRole; phone: string | null };
type Payload = { users: UserRow[]; actorRole: UserRole };

const STYLES = `
.users{min-height:100vh;background:var(--page-bg);color:var(--text-primary);padding-bottom:40px}
.top{height:76px;display:flex;align-items:center;gap:14px;padding:0 28px;background:var(--surface);border-bottom:1px solid var(--border-subtle)}
.top h1{font-size:20px;margin:0;flex:1;font-weight:800}
.iconBtn{width:42px;height:42px;display:grid;place-items:center;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-primary)}
.actor{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;color:var(--blue-bright);background:var(--blue-bright-13);border-radius:99px;padding:7px 11px}
.content{max-width:900px;margin:auto;padding:28px}
.state{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-muted)}
.notice{margin:0 0 14px;padding:10px 13px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--surface);font-size:12px}
.list{display:flex;flex-direction:column;gap:10px}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:12px;padding:14px 16px;border:1px solid var(--border-subtle);border-radius:16px;background:var(--surface)}
.who{display:flex;flex-direction:column;gap:4px;min-width:0}
.who strong{font-size:13px;overflow:hidden;text-overflow:ellipsis}
.who small{font-size:11px;color:var(--text-muted)}
.chip{font-size:11px;font-weight:800;padding:5px 9px;border-radius:8px;background:var(--glass-bg);color:var(--text-muted);white-space:nowrap}
.chip.owner,.chip.admin_supervisor{background:var(--blue-bright-13);color:var(--blue-bright)}
.control{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--text-muted)}
.control select{height:36px;padding:0 10px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--surface);color:var(--text-primary);font:inherit;font-size:12px}
.control select:disabled{opacity:.55;cursor:not-allowed}
.locked{grid-column:1/-1;font-size:10px;color:var(--favorite-red)}
.foot{margin-top:18px;font-size:11px;color:var(--text-muted);line-height:1.9}
@media(max-width:620px){.top{padding:0 15px}.content{padding:18px 14px}.row{grid-template-columns:1fr;gap:8px}.control{justify-content:space-between}}
`;

function UsersAndRoles() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/users", { cache: "no-store" });
    if (!response.ok) {
      setError(response.status === 403 ? "ما عندك صلاحية" : "تعذر تحميل المستخدمين");
      return;
    }
    setError("");
    setPayload((await response.json()) as Payload);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changeRole = async (row: UserRow, nextRole: UserRole) => {
    if (!payload) return;
    if (!canChangeRole(payload.actorRole, row.role, nextRole)) {
      setNotice("المشرف الاداري ما يقدر يغيّر دور المالك.");
      return;
    }
    setBusy(row.email);
    setNotice("");
    const response = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: row.email, role: nextRole }),
    });
    const result = (await response.json().catch(() => ({}))) as { error?: string };
    setBusy(null);
    if (!response.ok) {
      setNotice(result.error || "تعذر تحديث الدور.");
      return;
    }
    setNotice(`تم تحديث دور ${row.email} إلى ${ROLE_LABELS[nextRole]}.`);
    await load();
  };

  return (
    <main className="users" dir="rtl">
      <style>{STYLES}</style>
      <header className="top">
        <a className="iconBtn" href="/admin" aria-label="رجوع">
          <ArrowLeft size={20} />
        </a>
        <h1>المستخدمون والأدوار</h1>
        {payload ? (
          <span className="actor">
            <ShieldCheck size={14} />
            {ROLE_LABELS[payload.actorRole]}
          </span>
        ) : null}
      </header>
      <div className="content">
        {error ? <InlineState status="error" error={error} onRetry={() => { setError(""); void load(); }} /> : null}
        {!error && !payload ? <InlineState status="loading" label="جارٍ تحميل المستخدمين…" /> : null}
        {notice ? (
          <p className="notice" role="status">
            {notice}
          </p>
        ) : null}
        {payload && !payload.users.length ? <p className="state">ما في مستخدمين بعد.</p> : null}
        {payload && payload.users.length ? (
          <div className="list">
            {payload.users.map((row) => {
              const locked = !canChangeRole(payload.actorRole, row.role, row.role);
              return (
                <article className="row" key={row.email}>
                  <div className="who">
                    <strong>{row.name || <span dir="ltr">{row.email}</span>}</strong>
                    <small dir="ltr">{row.name ? row.email : "الاسم غير مسجّل"}</small>
                    <small dir="ltr">{row.phone || "بلا رقم"}</small>
                  </div>
                  <span className={"chip " + row.role}>{ROLE_LABELS[row.role]}</span>
                  <label className="control">
                    <span>الدور</span>
                    <select
                      value={row.role}
                      disabled={locked || busy === row.email}
                      onChange={(event) => void changeRole(row, event.target.value as UserRole)}
                      aria-label={"دور " + row.email}
                    >
                      {USER_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {locked ? <small className="locked">دور المالك محمي من المشرف الاداري</small> : null}
                </article>
              );
            })}
          </div>
        ) : null}
        <p className="foot">
          أي حساب جديد يُسجّل كمستخدم عادي حتى يغيّر المالك أو المشرف الاداري دوره من هنا.
        </p>
      </div>
    </main>
  );
}

export default function UsersAndRolesPage() {
  return (
    <AdminAccessGate>
      <UsersAndRoles />
    </AdminAccessGate>
  );
}
