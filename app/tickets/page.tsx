"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Ticket as TicketIcon, UserRound, MapPin, X, ChevronRight, Home, Heart } from "lucide-react";
import { mockTickets, ticketEvents, type TicketItem } from "@/data/mock-tickets";
import styles from "./tickets.module.css";

type TicketTab = "new" | "used";

function TicketPoster({ event, used }: { event: (typeof ticketEvents)[number]; used: boolean }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={styles.poster}>
      <div className={styles.posterArt}><TicketIcon /></div>
      <small>HADIR / حاضر</small>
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

  useEffect(() => {
    const saved = localStorage.getItem("hadir-theme") === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = saved;
  }, []);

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

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.header}>
        <Link href="/" className={styles.back} aria-label="العودة للرئيسية"><ChevronRight /></Link>
        <h1>تذاكري</h1>
        <span className={styles.headerSpacer} />
      </header>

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

      <nav className={styles.bottom} aria-label="التنقل الرئيسي">
        <Link href="/"><Home /><span>الرئيسية</span></Link>
        <Link href="/tickets" className={styles.activeNav}><TicketIcon /><span>تذاكري</span></Link>
        <button type="button"><Heart /><span>المفضلة</span></button>
      </nav>

      {selected && selectedEvent && (
        <div className={styles.sheetLayer} role="presentation" onClick={() => setSelected(null)}>
          <button className={styles.sheetScrim} aria-label="إغلاق تفاصيل التذكرة" onClick={() => setSelected(null)} />
          <section className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby="ticket-sheet-title" onClick={(event) => event.stopPropagation()}>
            <div className={styles.sheetHandle} />
            <button type="button" className={styles.closeSheet} onClick={() => setSelected(null)} aria-label="إغلاق"><X /></button>
            <h2 id="ticket-sheet-title">تفاصيل التذكرة</h2>
            <TicketQr value={selected.ticketNumber} />
            <p className={styles.qrNote}>رمز معاينة · غير صالح للمسح أو الدخول</p>
            <strong className={styles.sheetEvent}>{selectedEvent.title}</strong>
            <div className={styles.sheetMeta}><CalendarDays /> {selectedEvent.date} · {selectedEvent.time}</div>
            <div className={styles.sheetMeta}><MapPin /> {selectedEvent.place}</div>
            <div className={styles.sheetMeta}><UserRound /> {selected.attendees} {selected.attendees === 1 ? "شخص" : "أشخاص"}</div>
            <div className={styles.ticketNumber}><span>رقم التذكرة</span><b dir="ltr">{selected.ticketNumber}</b></div>
          </section>
        </div>
      )}
    </main>
  );
}
