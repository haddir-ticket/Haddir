"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Send, Users, CheckCircle2, RotateCcw } from "lucide-react";
import { ROLE_LABELS, USER_ROLES, type UserRole } from "@/lib/roles";

type Recent = {
  id: string;
  title: string;
  audience_label: string;
  sent_by: string;
  intended_count: number;
  landed_count: number;
  created_at: string;
};

type Overview = { counts: Record<string, number>; total: number; recent: Recent[] };

const TITLE_MAX = 120;
const BODY_MAX = 1000;

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Khartoum",
  }).format(date);
}

export default function BroadcastComposer() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<UserRole[]>([]);
  const [step, setStep] = useState<"edit" | "review" | "sent">("edit");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ intended: number; landed: number } | null>(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const response = await fetch("/api/admin/broadcast", { cache: "no-store" });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error((payload as { error?: string })?.error ?? "تعذر تحميل البيانات");
      setOverview(payload as Overview);
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : "تعذر تحميل البيانات");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const selectedCount = useMemo(() => {
    if (!overview) return 0;
    if (!audience.length) return overview.total;
    return audience.reduce((sum, role) => sum + (overview.counts[role] ?? 0), 0);
  }, [overview, audience]);

  const audienceText = audience.length ? audience.map((role) => ROLE_LABELS[role]).join("، ") : "الكل";

  const toggleRole = (role: UserRole) => {
    setAudience((current) => current.includes(role) ? current.filter((item) => item !== role) : [...current, role]);
    setError("");
  };

  const canReview = title.trim().length >= 3 && body.trim().length >= 3 && selectedCount > 0;

  const send = async () => {
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body: body.trim(), audience }),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error((payload as { error?: string })?.error ?? "تعذر الإرسال");
      const sent = payload as { intended: number; landed: number };
      setResult(sent);
      setStep("sent");
      setTitle("");
      setBody("");
      setAudience([]);
      void load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر الإرسال");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="broadcast" dir="rtl">
      <style jsx>{`
        .broadcast{display:grid;gap:18px;max-width:820px}
        .card{border:1px solid var(--border-subtle);border-radius:20px;background:var(--surface);padding:20px;box-shadow:var(--glass-shadow)}
        .card h3{margin:0 0 14px;font-size:15px;font-weight:800;display:flex;align-items:center;gap:8px}
        label{display:block;font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:7px}
        input,textarea{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--page-bg);color:var(--text-primary);font:inherit;font-size:14px}
        textarea{min-height:120px;resize:vertical;line-height:1.7}
        .row{display:grid;gap:14px;margin-bottom:14px}
        .chips{display:flex;flex-wrap:wrap;gap:8px}
        .chip{display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:0 13px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--page-bg);color:var(--text-primary);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
        .chip.on{background:#172B4D;color:#fff;border-color:#172B4D}
        .chip small{font-weight:600;opacity:.75}
        .meta{font-size:12px;color:var(--text-muted);margin-top:10px}
        .actions{display:flex;gap:10px;margin-top:6px}
        .primary{display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 20px;border:0;border-radius:14px;background:var(--blue-bright);color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer}
        .primary:disabled{opacity:.5;cursor:default}
        .ghost{display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 18px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--surface);color:var(--text-primary);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
        .reviewBox{border:1px solid var(--border-subtle);border-radius:16px;background:var(--page-bg);padding:16px}
        .reviewBox h4{margin:0 0 10px;font-size:14px;font-weight:800}
        .reviewBox p{margin:0 0 12px;font-size:13.5px;line-height:1.8;white-space:pre-wrap}
        .breakdown{display:grid;gap:6px;margin:0 0 12px;font-size:12.5px;color:var(--text-muted)}
        .breakdown div{display:flex;justify-content:space-between}
        .total{font-weight:800;color:var(--text-primary);border-top:1px solid var(--border-subtle);padding-top:8px;margin-top:4px}
        .notice{padding:12px 14px;border-radius:14px;font-size:13px;line-height:1.7}
        .error{background:var(--favorite-red-soft-7);color:var(--favorite-red)}
        .ok{background:rgba(22,163,74,.12);color:#15803D;display:flex;align-items:center;gap:8px;font-weight:700}
        .history{display:grid;gap:10px}
        .historyItem{display:grid;gap:4px;padding:12px 14px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--page-bg)}
        .historyItem strong{font-size:13px}
        .historyItem span{font-size:11.5px;color:var(--text-muted)}
        .historyItem b{font-size:12px;font-weight:800}
      `}</style>

      <section className="card">
        <h3><Users size={17} />إشعار جديد</h3>

        {step === "edit" ? (
          <>
            <div className="row">
              <div>
                <label htmlFor="broadcast-title">العنوان</label>
                <input id="broadcast-title" value={title} maxLength={TITLE_MAX} onChange={(event) => setTitle(event.target.value)} placeholder="مثال: فعالية جديدة في الخرطوم" />
              </div>
              <div>
                <label htmlFor="broadcast-body">النص</label>
                <textarea id="broadcast-body" value={body} maxLength={BODY_MAX} onChange={(event) => setBody(event.target.value)} placeholder="اكتب الرسالة اللي بتوصل للمستقبلين" />
              </div>
            </div>

            <div>
              <label>المستقبلون</label>
              <div className="chips">
                <button type="button" className={audience.length === 0 ? "chip on" : "chip"} onClick={() => setAudience([])}>
                  الكل <small>{overview ? overview.total.toLocaleString("en-US") : "…"}</small>
                </button>
                {USER_ROLES.map((role) => (
                  <button key={role} type="button" className={audience.includes(role) ? "chip on" : "chip"} onClick={() => toggleRole(role)}>
                    {ROLE_LABELS[role]} <small>{overview ? (overview.counts[role] ?? 0).toLocaleString("en-US") : "…"}</small>
                  </button>
                ))}
              </div>
              <p className="meta">الجمهور المختار: {audienceText} — يوصل إلى {selectedCount.toLocaleString("en-US")} حساب.</p>
            </div>

            {error ? <p className="notice error">{error}</p> : null}
            {loadError ? <p className="notice error">{loadError}</p> : null}

            <div className="actions">
              <button type="button" className="primary" disabled={!canReview} onClick={() => setStep("review")}>
                <Send size={16} />مراجعة الإرسال
              </button>
            </div>
          </>
        ) : null}

        {step === "review" ? (
          <>
            <div className="reviewBox">
              <h4>قبل ما ينرسل — راجع الجمهور والكلام</h4>
              <p><strong>{title.trim()}</strong>{"\n"}{body.trim()}</p>
              <div className="breakdown">
                {audience.length === 0 ? (
                  <div><span>كل الحسابات</span><span>{selectedCount.toLocaleString("en-US")}</span></div>
                ) : (
                  audience.map((role) => (
                    <div key={role}><span>{ROLE_LABELS[role]}</span><span>{(overview?.counts[role] ?? 0).toLocaleString("en-US")}</span></div>
                  ))
                )}
                <div className="total"><span>المجموع</span><span>{selectedCount.toLocaleString("en-US")}</span></div>
              </div>
            </div>
            {error ? <p className="notice error">{error}</p> : null}
            <div className="actions">
              <button type="button" className="primary" disabled={sending} onClick={() => { void send(); }}>
                <Send size={16} />{sending ? "جارٍ الإرسال…" : "إرسال الآن"}
              </button>
              <button type="button" className="ghost" disabled={sending} onClick={() => setStep("edit")}>
                <RotateCcw size={16} />رجوع للتعديل
              </button>
            </div>
          </>
        ) : null}

        {step === "sent" && result ? (
          <>
            <p className="notice ok"><CheckCircle2 size={17} />انرسل. وصل إلى {result.landed.toLocaleString("en-US")} من {result.intended.toLocaleString("en-US")} حساب.</p>
            {result.landed < result.intended ? <p className="notice error">في { (result.intended - result.landed).toLocaleString("en-US") } حساب ما وصلهم — شوف السجل تحت.</p> : null}
            <div className="actions">
              <button type="button" className="primary" onClick={() => { setStep("edit"); setResult(null); }}>
                <Send size={16} />إشعار جديد
              </button>
            </div>
          </>
        ) : null}
      </section>

      <section className="card">
        <h3>آخر الإشعارات المرسلة</h3>
        {overview && overview.recent.length ? (
          <div className="history">
            {overview.recent.map((item) => (
              <div className="historyItem" key={item.id}>
                <strong>{item.title}</strong>
                <span>{formatWhen(item.created_at)} • {item.audience_label} • أرسله {item.sent_by}</span>
                <b>وصل {item.landed_count.toLocaleString("en-US")} من {item.intended_count.toLocaleString("en-US")}</b>
              </div>
            ))}
          </div>
        ) : (
          <p className="meta">{overview ? "ما في إشعارات مرسلة بعد." : "جارٍ التحميل…"}</p>
        )}
      </section>
    </div>
  );
}
