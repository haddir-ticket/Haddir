"use client";

import { useResource } from "@/lib/use-resource";
import { useSession } from "next-auth/react";
import { customerBindings } from "@/lib/live-bindings";
import { subscribeLive } from "@/lib/realtime";
import ScreenState from "@/components/ScreenState";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, Ticket as TicketIcon, UserRound, X, Download } from "lucide-react";
import { toBlob } from "html-to-image";
type TicketEvent = { title: string; date: string; time: string; place: string; image?: string };
type TicketItem = { ticketNumber: string; status: "new" | "used"; attendees: number; qr?: string; code?: string; usedAt?: string; usedBy?: string; event: TicketEvent };
import { qrMatrix } from "@/lib/qr";
import styles from "./tickets.module.css";

type TicketTab = "new" | "used";

function TicketPoster({ event, used }: { event: TicketEvent; used: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={styles.poster}>
      <div className={styles.posterArt}><TicketIcon /></div>
      <small>Haddir / حاضر</small>
      {event.image ? (
        <>
          {!loaded && <span className={styles.posterSkeleton} />}
          <img ref={(node) => { if (node && node.complete && !loaded) setLoaded(true); }} src={event.image} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} className={loaded ? styles.posterLoaded : ""} />
        </>
      ) : null}
      <span className={styles.posterGlow} />
      {used && <span className={styles.posterGray} />}
    </div>
  );
}

function manualEntryCode(ticketNumber: string) {
  let hash = 0;
  for (const char of ticketNumber) hash = (hash * 131 + char.charCodeAt(0)) % 10000000000;
  return Math.floor(hash).toString().padStart(10, "0");
}
function formatManualCode(code: string) { return `${code.slice(0, 4)} ${code.slice(4, 7)} ${code.slice(7)}`; }

function TicketQr({ value }: { value: string }) {
  const code = useMemo(() => {
    const modules = qrMatrix(value);
    let path = "";
    for (let row = 0; row < modules.length; row++) {
      for (let col = 0; col < modules.length; col++) {
        if (modules[row][col]) path += "M" + col + " " + row + "h1v1h-1z";
      }
    }
    return { path, size: modules.length };
  }, [value]);
  return <svg className={styles.qr} viewBox={"0 0 " + code.size + " " + code.size} role="img" aria-label="رمز QR للتذكرة" shapeRendering="crispEdges">
    <rect width={code.size} height={code.size} fill="#FFFFFF" />
    <path d={code.path} fill="#0B0B0F" />
  </svg>;
}

function TicketCard({ ticket, onOpen }: { ticket: TicketItem; onOpen: (ticket: TicketItem) => void }) {
  const event = ticket.event;
  const used = ticket.status === "used";
  return (
    <button type="button" className={`${styles.ticketCard} ${used ? styles.usedCard : ""}`} onClick={() => onOpen(ticket)} aria-label={`تفاصيل تذكرة ${event.title}`}>
      <TicketPoster event={event} used={used} />
      <span className={styles.ticketInfo}>
        <span className={`${styles.status} ${used ? styles.usedStatus : ""}`}>{used ? "مستخدمة" : "جديدة"}</span>
        <strong className={styles.eventTitle}>{event.title}</strong>
        <span className={styles.meta}><CalendarDays /> <span>{event.date} · {event.time}</span></span>
        <span className={styles.meta}><UserRound /> <span>{ticket.attendees} {ticket.attendees === 1 ? "شخص" : "أشخاص"}</span></span>
      </span>
    </button>
  );
}

export default function TicketsPage() {
  const [tab, setTab] = useState<TicketTab>("new");
  const [selected, setSelected] = useState<TicketItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveDone, setSaveDone] = useState(false);
  const saveAttemptRef = useRef(0);
  const saveDoneTimerRef = useRef<number | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("haddir:ticket-sheet", { detail: Boolean(selected) }));
    return () => {
      window.dispatchEvent(new CustomEvent("haddir:ticket-sheet", { detail: false }));
    };
  }, [selected]);

  useEffect(() => {
    if (!selected) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [selected]);

  const ticketsResource = useResource<TicketItem[]>("tickets", async () => {
    const response = await fetch("/api/tickets", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 ? "سجّل الدخول بحساب قوقل لعرض تذاكرك." : "تعذّر تحميل التذاكر");
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  });
  const tickets = ticketsResource.data ?? [];

  const { data: session } = useSession();
  const signedInEmail = session?.user?.email ?? "";

  // Live: this person's own tickets and notices, filtered by their email, and
  // only while this page is open.
  useEffect(() => {
    if (!signedInEmail) return;
    return subscribeLive(customerBindings(signedInEmail));
  }, [signedInEmail]);

  const uniqueTickets = useMemo(() => {
    const seen = new Set<string>();
    return tickets.filter((ticket) => {
      if (seen.has(ticket.ticketNumber)) return false;
      seen.add(ticket.ticketNumber);
      return true;
    });
  }, [tickets]);
  // A ticket that was not here a moment ago means the admin just approved the
  // payment, so say so instead of silently growing the list.
  const knownTicketsRef = useRef<Set<string> | null>(null);
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  useEffect(() => {
    // Only compare once the list has actually loaded: going from "still loading"
    // to "your tickets" is not a new ticket.
    if (ticketsResource.status !== "ready") return;
    const numbers = new Set(uniqueTickets.map((ticket) => ticket.ticketNumber));
    const previous = knownTicketsRef.current;
    knownTicketsRef.current = numbers;
    if (!previous) return;
    if ([...numbers].some((number) => !previous.has(number))) setPaymentConfirmed(true);
  }, [ticketsResource.status, uniqueTickets]);

  useEffect(() => {
    const requestedTicket = new URLSearchParams(window.location.search).get("ticket");
    if (!requestedTicket) return;
    const ticket = uniqueTickets.find((item) => item.ticketNumber === requestedTicket);
    if (ticket) {
      setTab(ticket.status === "new" ? "new" : "used");
      setSelected(ticket);
    }
    window.history.replaceState(null, "", "/tickets");
  }, [uniqueTickets]);

  const newTickets = uniqueTickets.filter((ticket) => ticket.status === "new");
  const usedTickets = uniqueTickets.filter((ticket) => ticket.status === "used");
  const shownTickets = tab === "new" ? newTickets : usedTickets;
  const selectedEvent = selected?.event ?? null;
  const manualCode = selected ? (selected.code || manualEntryCode(selected.ticketNumber)) : "";
  const ticketImageRef = useRef<HTMLElement | null>(null);

  const saveTicketImage = async () => {
    if (saving) {
      saveAttemptRef.current += 1;
      setSaving(false);
      setSaveDone(false);
      if (saveDoneTimerRef.current !== null) window.clearTimeout(saveDoneTimerRef.current);
      return;
    }
    if (!selected || !ticketImageRef.current) return;
    const attempt = ++saveAttemptRef.current;
    const isCurrentAttempt = () => saveAttemptRef.current === attempt;
    setSaveDone(false);
    setSaving(true);
    try {
      await document.fonts.ready;
      if (!isCurrentAttempt()) return;
      const blob = await toBlob(ticketImageRef.current, {
        pixelRatio: 2,
        backgroundColor: getComputedStyle(document.documentElement).getPropertyValue("--white").trim(),
        cacheBust: true,
      });
      if (!isCurrentAttempt()) return;
      if (!blob) throw new Error("PNG conversion failed");

      const safeNumber = selected.ticketNumber.replace(/^HD-/, "").replace(/[^a-zA-Z0-9-]/g, "_").replace(/-/g, "_");
      const fileName = "ticket-HD-" + safeNumber + ".png";
      const file = new File([blob], fileName, { type: "image/png" });

      const canShareFile = typeof navigator.share === "function"
        && typeof navigator.canShare === "function"
        && navigator.canShare({ files: [file] });
      const supportsDownload = "download" in HTMLAnchorElement.prototype;

      if (!supportsDownload && canShareFile) {
        await navigator.share({ files: [file], title: "تذكرتي" });
      } else {
        if (!isCurrentAttempt()) return;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = fileName;
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }

      if (!isCurrentAttempt()) return;
      setToast("تم حفظ التذكرة");
      window.setTimeout(() => setToast(""), 2600);
      setSaving(false);
      setSaveDone(true);
      saveDoneTimerRef.current = window.setTimeout(() => setSaveDone(false), 1500);
    } catch (error) {
      if (isCurrentAttempt() && !(error instanceof DOMException && error.name === "AbortError")) {
        setToast("تعذّر حفظ التذكرة");
        window.setTimeout(() => setToast(""), 2600);
      }
    } finally {
      if (isCurrentAttempt()) setSaving(false);
    }
  };

  return (
    <main className={styles.page} dir="rtl">

      <section className={styles.content}>
        <div className={styles.tabs} role="tablist" aria-label="حالة التذاكر">
          <button type="button" role="tab" aria-selected={tab === "new"} className={tab === "new" ? styles.activeTab : ""} onClick={() => setTab("new")}>
            تذاكر جديدة <span>{newTickets.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === "used"} className={tab === "used" ? styles.activeTab : ""} onClick={() => setTab("used")}>
            تذاكر مستخدمة <span>{usedTickets.length}</span>
          </button>
        </div>

        {paymentConfirmed && (
          <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", marginBottom: 14, borderRadius: 16, background: "color-mix(in srgb, var(--lime) 16%, transparent)", border: "1px solid color-mix(in srgb, var(--lime) 45%, transparent)", color: "var(--text-primary)", fontSize: 13.5, fontWeight: 700 }}>
            تم تأكيد دفعك، تذكرتك جاهزة
          </div>
        )}

        <ScreenState status={ticketsResource.status} error={ticketsResource.error} onRetry={ticketsResource.reload} label="جارٍ تحميل تذاكرك…">
        {shownTickets.length ? (
          <div className={styles.ticketList}>
            {shownTickets.map((ticket) => <TicketCard key={ticket.ticketNumber} ticket={ticket} onOpen={setSelected} />)}
          </div>
        ) : (
          <div className={styles.empty}>
            <div className={styles.emptyIcon}><TicketIcon /></div>
            <h2>ما عندك تذاكر لسه</h2>
            <p>احجز مكانك في فعالية تحبها وخليك حاضر.</p>
            <Link href="/" className={styles.explore}>استكشف الفعاليات</Link>
          </div>
        )}
        </ScreenState>
      </section>



      {toast && <div className={styles.toast} role="status">{toast}</div>}
      {selected && selectedEvent && (
        <div className={styles.sheetLayer} role="presentation" onClick={() => setSelected(null)}>
          <button className={styles.sheetScrim} aria-label="إغلاق تفاصيل التذكرة" onClick={() => setSelected(null)} />
          <section className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="ticket-sheet-title" onClick={(event) => event.stopPropagation()}>
            <div className={styles.sheetHandle} />
            <button type="button" className={styles.closeSheet} onClick={() => setSelected(null)} aria-label="إغلاق"><X /></button>
            <article className={styles.ticketDocument} ref={ticketImageRef}>
              <header className={styles.ticketDocHeader}>
                <img className={styles.ticketDocLogo} src="/logo/haddir-logo-print.png" alt="شعار حاضر" />
                <span className={`${styles.ticketDocStatus} ${selected.status === "used" ? styles.ticketDocUsed : ""}`}>{selected.status === "used" ? "مستخدمة" : "تذكرة صالحة"}</span>
              </header>
              <div className={styles.ticketDocDashed} />
              <div className={styles.ticketDocHeading}>
                <span>تذكرة دخول</span>
                <h2 id="ticket-sheet-title">{selectedEvent.title}</h2>
              </div>
              <div className={styles.ticketDetailsGrid}>
                <div><span>رقم الحجز</span><b dir="ltr">{selected.ticketNumber}</b></div>
                <div><span>نوع التذكرة</span><b>تذكرة عامة</b></div>
                <div><span>الموقع</span><b>{selectedEvent.place}</b></div>
                <div><span>التاريخ</span><b>{selectedEvent.date} · {selectedEvent.time}</b></div>
                <div><span>عدد الأشخاص</span><b>{selected.attendees} {selected.attendees === 1 ? "شخص" : "أشخاص"}</b></div>
              </div>
              <TicketQr value={selected.qr || selected.ticketNumber} />
              <p className={styles.ticketDocScanNote}>امسح الرمز للتحقق من التذكرة، أو أدخل الكود يدوياً عند البوابة</p>
              <div className={styles.ticketDocCode}>
                <span>كود الدخول · 10 أرقام</span>
                <div dir="ltr">
                  <b>{formatManualCode(manualCode)}</b>
                </div>
              </div>
              <p className={styles.ticketDocFooter}>احتفظ بتذكرتك وأبرزها عند الدخول</p>
            </article>
            <button type="button" className={`${styles.saveTicket} ${saving ? styles.saveTicketSaving : ""} ${saveDone ? styles.saveTicketDone : ""}`} onClick={saveTicketImage} aria-label={saving ? "إلغاء حفظ التذكرة" : saveDone ? "تم حفظ التذكرة" : "حفظ التذكرة كصورة"}>
              {saving ? <svg className={styles.downloadRing} viewBox="0 0 36 36" aria-hidden="true"><circle className={styles.downloadRingTrack} cx="18" cy="18" r="15.5" /><circle className={styles.downloadRingProgress} cx="18" cy="18" r="15.5" /></svg> : saveDone ? <span className={styles.downloadDoneIcon} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4L19 7" /></svg></span> : <><Download /> <span>حفظ التذكرة كصورة</span></>}
              <span className={styles.saveTicketLive} aria-live="polite">{saving ? "جارٍ حفظ الصورة، اضغط للإلغاء" : saveDone ? "تم حفظ التذكرة" : ""}</span>
            </button>
          </section>
        </div>
      )}
    </main>
  );
}