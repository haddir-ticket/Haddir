"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Ticket as TicketIcon, UserRound, MapPin, X, Download, Copy } from "lucide-react";
import { mockTickets, ticketEvents, type TicketItem } from "@/data/mock-tickets";
import styles from "./tickets.module.css";

type TicketTab = "new" | "used";

function TicketPoster({ event, used }: { event: (typeof ticketEvents)[number]; used: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={styles.poster}>
      <div className={styles.posterArt}><TicketIcon /></div>
      <small>Haddir / حاضر</small>
      {event.image ? (
        <>
          {!loaded && <span className={styles.posterSkeleton} />}
          <img src={event.image} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} className={loaded ? styles.posterLoaded : ""} />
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
  const cells = useMemo(() => {
    let seed = [...value].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) >>> 0, 17);
    return Array.from({ length: 25 * 25 }, (_, index) => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const x = index % 25;
      const y = Math.floor(index / 25);
      const finder = (fx: number, fy: number) => {
        const dx = x - fx, dy = y - fy;
        if (dx < 0 || dx > 6 || dy < 0 || dy > 6) return null;
        return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
      };
      const f = finder(0, 0) ?? finder(18, 0) ?? finder(0, 18);
      return f === null ? (seed & 3) === 0 : f;
    });
  }, [value]);
  return <svg className={styles.qr} viewBox="0 0 25 25" role="img" aria-label="رمز QR تجريبي للتذكرة">
    <rect width="25" height="25" fill="#fff" />
    {cells.map((on, i) => on ? <rect key={i} x={i % 25} y={Math.floor(i / 25)} width="1" height="1" fill="#252943" /> : null)}
  </svg>;
}

function TicketCard({ ticket, onOpen }: { ticket: TicketItem; onOpen: (ticket: TicketItem) => void }) {
  const event = ticketEvents.find((item) => item.id === ticket.eventId);
  if (!event) return null;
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
  const [toast, setToast] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("hadir-theme") === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = saved;
  }, []);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("hadir:ticket-sheet", { detail: Boolean(selected) }));
    return () => {
      window.dispatchEvent(new CustomEvent("hadir:ticket-sheet", { detail: false }));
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

  const uniqueTickets = useMemo(() => {
    const seen = new Set<string>();
    return mockTickets.filter((ticket) => {
      if (seen.has(ticket.ticketNumber)) return false;
      seen.add(ticket.ticketNumber);
      return true;
    });
  }, []);
  const newTickets = uniqueTickets.filter((ticket) => ticket.status === "new");
  const usedTickets = uniqueTickets.filter((ticket) => ticket.status === "used");
  const shownTickets = tab === "new" ? newTickets : usedTickets;
  const selectedEvent = selected ? ticketEvents.find((event) => event.id === selected.eventId) : null;
  const manualCode = selected ? manualEntryCode(selected.ticketNumber) : "";

  const saveTicketImage = async () => {
    if (!selected || !selectedEvent || saving) return;
    setSaving(true);
    try {
      await document.fonts.ready;
      const scale = 2;
      const width = 900, height = 1360;
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.scale(scale, scale);
      const dark = document.documentElement.dataset.theme === "dark";
      const fg = "#252943";
      const muted = "#73788C";
      const card = "#FFFFFF";
      ctx.fillStyle = dark ? "#20233B" : "#F4F5F9";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = card;
      ctx.beginPath(); ctx.roundRect(24, 24, width - 48, height - 48, 34); ctx.fill();
      ctx.strokeStyle = "rgba(37,41,67,.1)"; ctx.lineWidth = 2; ctx.stroke();

      ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.fillStyle = fg;
      ctx.font = "700 30px 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText("حاضر / Haddir", 820, 94);
      const used = selected.status === "used";
      ctx.fillStyle = used ? "#E1E3EA" : "#E3FF3B";
      ctx.beginPath(); ctx.roundRect(60, 58, used ? 150 : 205, 48, 24); ctx.fill();
      ctx.fillStyle = used ? "#555A70" : fg;
      ctx.textAlign = "center"; ctx.font = "700 22px 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText(used ? "مستخدمة" : "تذكرة صالحة", used ? 135 : 162, 89);

      ctx.strokeStyle = "rgba(115,120,140,.55)"; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(60, 145); ctx.lineTo(840, 145); ctx.stroke(); ctx.setLineDash([]);

      ctx.textAlign = "right"; ctx.direction = "rtl"; ctx.fillStyle = muted;
      ctx.font = "500 20px 'IBM Plex Sans Arabic', sans-serif"; ctx.fillText("تذكرة دخول", 820, 200);
      ctx.fillStyle = fg; ctx.font = "700 36px 'IBM Plex Sans Arabic', sans-serif";
      const titleWords = selectedEvent.title.split(" "); let titleLine = ""; const titleLines: string[] = [];
      for (const word of titleWords) { const next = titleLine ? titleLine + " " + word : word; if (ctx.measureText(next).width > 760 && titleLine) { titleLines.push(titleLine); titleLine = word; } else titleLine = next; }
      if (titleLine) titleLines.push(titleLine);
      titleLines.slice(0, 2).forEach((line, i) => ctx.fillText(line, 820, 252 + i * 44));

      const details = [
        { label: "رقم الحجز", value: selected.ticketNumber, x: 820, y: 350 },
        { label: "نوع التذكرة", value: "تذكرة عامة (معاينة)", x: 430, y: 350 },
        { label: "الموقع", value: selectedEvent.place, x: 820, y: 450 },
        { label: "التاريخ", value: selectedEvent.date + " · " + selectedEvent.time, x: 430, y: 450 },
        { label: "عدد الأشخاص", value: String(selected.attendees) + (selected.attendees === 1 ? " شخص" : " أشخاص"), x: 820, y: 550 },
      ];
      for (const item of details) {
        ctx.textAlign = "right"; ctx.direction = "rtl"; ctx.fillStyle = muted;
        ctx.font = "500 18px 'IBM Plex Sans Arabic', sans-serif"; ctx.fillText(item.label, item.x, item.y);
        ctx.fillStyle = fg; ctx.font = "700 23px 'IBM Plex Sans Arabic', sans-serif"; ctx.fillText(item.value, item.x, item.y + 34);
      }

      const qrSize = 260, qx = (width - qrSize) / 2, qy = 650, cell = qrSize / 25;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(qx - 18, qy - 18, qrSize + 36, qrSize + 36, 18); ctx.fill();
      let seed = [...selected.ticketNumber].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) >>> 0, 17);
      const finder = (x: number, y: number, fx: number, fy: number) => { const dx=x-fx,dy=y-fy; if(dx<0||dx>6||dy<0||dy>6)return null; return dx===0||dx===6||dy===0||dy===6||(dx>=2&&dx<=4&&dy>=2&&dy<=4); };
      ctx.fillStyle = fg;
      for(let i=0;i<625;i++){seed=(seed*1664525+1013904223)>>>0;const x=i%25,y=Math.floor(i/25);const on=finder(x,y,0,0)??finder(x,y,18,0)??finder(x,y,0,18)??((seed&3)===0);if(on)ctx.fillRect(qx+x*cell,qy+y*cell,cell,cell);}
      ctx.textAlign = "center"; ctx.direction = "rtl"; ctx.fillStyle = muted;
      ctx.font = "500 18px 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText("امسح الرمز للتحقق من التذكرة، أو أدخل الكود يدوياً عند البوابة", width / 2, 960);
      ctx.fillStyle = fg; ctx.font = "500 18px 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText("كود الدخول · 10 أرقام", width / 2, 1030);
      ctx.direction = "ltr"; ctx.font = "700 38px monospace"; ctx.fillText(formatManualCode(manualCode), width / 2, 1090);
      ctx.direction = "rtl"; ctx.fillStyle = muted; ctx.font = "500 18px 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText("احتفظ بتذكرتك وأبرزها عند الدخول", width / 2, 1215);
      ctx.fillStyle = muted; ctx.font = "500 15px 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText("رمز معاينة — غير صالح للمسح أو الدخول", width / 2, 1260);

      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PNG conversion failed")), "image/png"));
      const safeNumber = selected.ticketNumber.replace(/^HD-/, "").replace(/[^a-zA-Z0-9-]/g, "_").replace(/-/g, "_");
      const fileName = "ticket-HD-" + safeNumber + ".png";
      const file = new File([blob], fileName, { type: "image/png" });
      let shared = false;
      if (typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "تذكرتي", text: "تذكرة فعالية — صورة معاينة غير صالحة للمسح" });
          shared = true;
        } catch (shareError) {
          if (shareError instanceof DOMException && shareError.name === "AbortError") throw shareError;
        }
      }
      if (!shared) {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a"); anchor.href = url; anchor.download = fileName; anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      setToast("تم حفظ التذكرة"); setTimeout(() => setToast(""), 2600);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setToast("تعذّر حفظ التذكرة"); setTimeout(() => setToast(""), 2600);
      }
    } finally { setSaving(false); }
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
      </section>



      {toast && <div className={styles.toast} role="status">{toast}</div>}
      {selected && selectedEvent && (
        <div className={styles.sheetLayer} role="presentation" onClick={() => setSelected(null)}>
          <button className={styles.sheetScrim} aria-label="إغلاق تفاصيل التذكرة" onClick={() => setSelected(null)} />
          <section className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="ticket-sheet-title" onClick={(event) => event.stopPropagation()}>
            <div className={styles.sheetHandle} />
            <button type="button" className={styles.closeSheet} onClick={() => setSelected(null)} aria-label="إغلاق"><X /></button>
            <article className={styles.ticketDocument}>
              <header className={styles.ticketDocHeader}>
                <b className={styles.ticketDocBrand}>حاضر / Haddir</b>
                <span className={`${styles.ticketDocStatus} ${selected.status === "used" ? styles.ticketDocUsed : ""}`}>{selected.status === "used" ? "مستخدمة" : "تذكرة صالحة"}</span>
              </header>
              <div className={styles.ticketDocDashed} />
              <div className={styles.ticketDocHeading}>
                <span>تذكرة دخول</span>
                <h2 id="ticket-sheet-title">{selectedEvent.title}</h2>
              </div>
              <div className={styles.ticketDetailsGrid}>
                <div><span>رقم الحجز</span><b dir="ltr">{selected.ticketNumber}</b></div>
                <div><span>نوع التذكرة</span><b>تذكرة عامة (معاينة)</b></div>
                <div><span>الموقع</span><b>{selectedEvent.place}</b></div>
                <div><span>التاريخ</span><b>{selectedEvent.date} · {selectedEvent.time}</b></div>
                <div><span>عدد الأشخاص</span><b>{selected.attendees} {selected.attendees === 1 ? "شخص" : "أشخاص"}</b></div>
              </div>
              <TicketQr value={selected.ticketNumber} />
              <p className={styles.ticketDocQrNote}>رمز معاينة — غير صالح للمسح أو الدخول</p>
              <p className={styles.ticketDocScanNote}>امسح الرمز للتحقق من التذكرة، أو أدخل الكود يدوياً عند البوابة</p>
              <div className={styles.ticketDocCode}>
                <span>كود الدخول · 10 أرقام</span>
                <div dir="ltr">
                  <b>{formatManualCode(manualCode)}</b>
                  <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(manualCode); setToast("تم نسخ رقم الإدخال"); setTimeout(() => setToast(""), 2600); } catch { setToast("تعذّر نسخ الرقم"); setTimeout(() => setToast(""), 2600); } }} aria-label="نسخ كود الدخول"><Copy /></button>
                </div>
              </div>
              <p className={styles.ticketDocFooter}>احتفظ بتذكرتك وأبرزها عند الدخول</p>
            </article>
            <button type="button" className={styles.saveTicket} onClick={saveTicketImage} disabled={saving}>
              <Download /> <span>{saving ? "جارٍ تجهيز الصورة..." : "حفظ التذكرة كصورة"}</span>
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
