"use client";

import { startNavigation } from "@/lib/navigation-signal";
import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import type { SupabaseEventItem } from "@/lib/events";
import homeStyles from "@/components/HaddirHome.module.css";
import styles from "./event-detail.module.css";
import { getFavorites } from "@/lib/favorites";
import { DATA_CHANGED_EVENT } from "@/lib/use-resource";
import { price } from "@/lib/format";
import { addFavorite, fetchFavorites, removeFavorite } from "@/lib/favorites-api";

type IconName = "back" | "favorite" | "share" | "navigate" | "location";

function EventIcon({ name, filled = false }: { name: IconName; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill={name === "favorite" && filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {name === "back" && <path d="M9 6l6 6-6 6" />}
      {name === "favorite" && <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.9 3.6 4.5 7 4.5c2 0 3.5 1.1 5 3 1.5-1.9 3-3 5-3 3.4 0 5.3 3.4 4.2 6.6-1.7 4.8-9.2 9.4-9.2 9.4z" />}
      {name === "share" && <>
        <circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" />
        <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
      </>}
      {name === "navigate" && <path d="M3.5 11.5L20.5 3.5l-8 17-2-7.5z" />}
      {name === "location" && <>
        <path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z" />
        <circle cx="12" cy="9.5" r="2.5" />
      </>}
    </svg>
  );
}

function CalendarIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17" />
  </svg>;
}


export default function EventDetailView({ event, number }: { event: SupabaseEventItem; number: number }) {
  const router = useRouter();
  // The event page is rendered on the server, so a change to the row (price,
  // place, date) only reaches it by asking the server for the page again. The
  // realtime bridge tells us when the events table moved.
  useEffect(() => {
    const onChanged = (event: Event) => {
      const keys = ((event as CustomEvent<string[]>).detail ?? []) as string[];
      if (!keys.length || keys.includes("event-page")) router.refresh();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, [router]);

  const { data: session } = useSession();
  const requestSignIn = () => window.dispatchEvent(new Event("haddir:google-signin-prompt"));
  const tiers = event?.ticketTiers ? [...event.ticketTiers].sort((a, b) => a.price - b.price) : [];
  const [favorite, setFavorite] = useState(false);
  const [favoriteOff, setFavoriteOff] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const countRef = useRef(count);
  const [rolling, setRolling] = useState(false);
  const [rollingFrom, setRollingFrom] = useState(1);
  const [rollDirection, setRollDirection] = useState<"up" | "down">("up");
  const [bumpTick, setBumpTick] = useState(0);
  const holdTimer = useRef<number | null>(null);
  const holdStartedAt = useRef(0);
  const holdDirection = useRef(-1);
  const pointerStepActive = useRef(false);
  const pointerStopHandler = useRef<(() => void) | null>(null);
  const suppressPointerClick = useRef(false);
  const previousCount = useRef(count);
  const quantityCardRef = useRef<HTMLElement | null>(null);
  const pickedTierRef = useRef(false);

  useEffect(() => {
    if (!event) return;
    if (!session?.user) { setFavorite(getFavorites().includes(event.id)); return; }
    let live = true;
    void fetchFavorites().then((ids) => { if (live) setFavorite(ids.includes(event.id)); });
    return () => { live = false; };
  }, [event?.id, session?.user]);

  useEffect(() => {
    if (!pickedTierRef.current) return;
    if (!selectedCategory) return;
    quantityCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selectedCategory]);

  useEffect(() => {
    if (count === previousCount.current) return;
    setRollingFrom(previousCount.current);
    setRollDirection(count > previousCount.current ? "up" : "down");
    previousCount.current = count;
    setRolling(true);
    const timer = window.setTimeout(() => setRolling(false), 250);
    return () => window.clearTimeout(timer);
  }, [count]);

  useEffect(() => () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); }, []);

  const stopHold = () => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    pointerStepActive.current = false;
    if (pointerStopHandler.current) {
      window.removeEventListener("pointerup", pointerStopHandler.current);
      window.removeEventListener("pointercancel", pointerStopHandler.current);
      pointerStopHandler.current = null;
    }
  };

  const stepCount = (direction: -1 | 1) => {
    if (!selectedTicket) return;
    const value = countRef.current;
    const next = Math.max(0, Math.min(maxCount, value + direction));
    countRef.current = next;
    setCount(next);
    if (next === value || next === 0 || next === maxCount) setBumpTick((tick) => tick + 1);
  };

  const scheduleHoldStep = () => {
    const elapsed = Date.now() - holdStartedAt.current;
    const delay = Math.max(65, 280 - Math.floor(elapsed / 550) * 35);
    holdTimer.current = window.setTimeout(() => {
      stepCount(holdDirection.current as -1 | 1);
      if (pointerStepActive.current) scheduleHoldStep();
    }, delay);
  };

  const startHold = (direction: -1 | 1, event: React.PointerEvent<HTMLButtonElement>) => {
    if (!selectedTicket || event.button !== 0) return;
    event.preventDefault();
    stopHold();
    pointerStepActive.current = true;
    const releaseHold = () => stopHold();
    pointerStopHandler.current = releaseHold;
    window.addEventListener("pointerup", releaseHold, { once: true });
    window.addEventListener("pointercancel", releaseHold, { once: true });
    suppressPointerClick.current = true;
    holdDirection.current = direction;
    holdStartedAt.current = Date.now();
    stepCount(direction);
    holdTimer.current = window.setTimeout(scheduleHoldStep, 360);
  };

  const onCounterKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!selectedTicket) return;
    if (event.key === "ArrowUp") { event.preventDefault(); stepCount(1); }
    else if (event.key === "ArrowDown") { event.preventDefault(); stepCount(-1); }
    else if (event.key === "PageUp") { event.preventDefault(); if (countRef.current === 5) setBumpTick((tick) => tick + 1); countRef.current = 5; setCount(5); }
    else if (event.key === "PageDown") { event.preventDefault(); if (countRef.current === 0) setBumpTick((tick) => tick + 1); countRef.current = 0; setCount(0); }
    else if (event.key === "Home") { event.preventDefault(); if (countRef.current === 0) setBumpTick((tick) => tick + 1); countRef.current = 0; setCount(0); }
    else if (event.key === "End") { event.preventDefault(); if (countRef.current === 5) setBumpTick((tick) => tick + 1); countRef.current = 5; setCount(5); }
  };

  useEffect(() => {
    window.history.pushState({ eventDetailGuard: true }, "", window.location.href);
    const onPopState = () => router.replace("/");
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [router]);


  const selectedTicket = tiers.find((ticket) => ticket.id === selectedCategory);
  // The stepper can never ask for more than the tier has left, and never more
  // than the 5-per-booking limit. The server still checks capacity on its own.
  const maxCount = selectedTicket && typeof selectedTicket.remaining === "number"
    ? Math.min(5, Math.max(0, selectedTicket.remaining))
    : 5;
  const mapUrl = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(event.place);

  const shareEvent = async () => {
    const shareData = { title: event.title, text: event.title, url: window.location.href };
    if (navigator.share) await navigator.share(shareData);
    else if (navigator.clipboard) await navigator.clipboard.writeText(window.location.href);
  };

  return (
    <>
      <style jsx global>{`
        :root[data-theme="dark"] .${styles.infoIcon} {
          background: var(--lime-soft-16);
          color: var(--lime);
        }
      `}</style>
      <main className={styles.page} dir="rtl">
      <div className={styles.content}>
        <section className={styles.hero} aria-label={event.title} style={{ width: "100vw", marginInline: "calc(50% - 50vw)", height: "clamp(290px, 54vh, 400px)", minHeight: 290, borderRadius: "0 0 26px 26px" }}>
          {event.image ? <img className={styles.heroImage} src={event.image} alt={event.title} /> : <div className={styles.heroArtwork} aria-hidden="true"><span>HADDIR</span><b>{String(number).padStart(2, "0")}</b></div>}
          <div className={styles.heroShade} />
          <div className={styles.heroActions} style={{ top: "calc(16px + env(safe-area-inset-top))" }}>
            <button type="button" className={styles.heroButton} onClick={() => { startNavigation(); router.replace("/"); }} aria-label="العودة للرئيسية"><EventIcon name="back" /></button>
            <div className={styles.heroActionGroup}>
              <button type="button" className={styles.heroButton} onClick={shareEvent} aria-label="مشاركة الفعالية"><EventIcon name="share" /></button>
              <button type="button" className={`${styles.heroButton} ${favorite ? styles.favoriteActive : ""} ${favoriteOff ? styles.favoriteOff : ""}`} onClick={() => { if (!session?.user) { requestSignIn(); return; } if (favorite) { setFavoriteOff(true); window.setTimeout(() => setFavoriteOff(false), 180); } else { setFavoriteOff(false); } const next = !favorite; setFavorite(next); if (next) void addFavorite(event.id); else void removeFavorite(event.id); }} aria-label={favorite ? "إزالة من المفضلة" : "إضافة إلى المفضلة"} aria-pressed={favorite}><EventIcon name="favorite" filled={favorite} />{favorite && <><span className={styles.favoriteRing} aria-hidden="true" /><span className={styles.favoriteSparks} aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</span></>}</button>
            </div>
          </div>
          <div className={styles.heroCaption}>
            <h1>{event.title}</h1>
            <small className={`${homeStyles.thumbCategory} ${styles.heroCategory}`}>{event.category}</small>
          </div>
        </section>

        <section className={styles.infoCard} aria-label="موعد الفعالية">
          <div className={styles.infoIcon}><CalendarIcon /></div>
          <div><strong>{event.date}</strong><span>{event.time}</span></div>
        </section>

        <a className={styles.locationCard} href={mapUrl} target="_blank" rel="noopener noreferrer">
          <div className={styles.infoIcon}><EventIcon name="location" /></div>
          <div className={styles.locationText}><strong>{event.place}</strong><span>عرض الموقع على الخريطة</span></div>
          <EventIcon name="navigate" />
        </a>

        <section className={styles.description}>
          <h2>عن الفعالية</h2>
          <p>{event.about}</p>
        </section>

        <section className={styles.ticketSection}>
          <h2>فئات التذاكر</h2>
          <div className={styles.ticketList}>
            {tiers.map((ticket) => {
              const active = selectedCategory === ticket.id;
              const soldOut = typeof ticket.remaining === "number" && ticket.remaining <= 0;
              return <button type="button" key={ticket.id} disabled={soldOut} aria-disabled={soldOut} className={`${styles.ticketOption} ${active ? styles.ticketSelected : ""}${soldOut ? " " + styles.ticketSoldOut : ""}`} onClick={() => { if (soldOut) return; pickedTierRef.current = true; if (active) { quantityCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); return; } setSelectedCategory(ticket.id); countRef.current = 0; setCount(0); }} aria-pressed={active}>
                <span className={`${styles.radio} ${active ? styles.radioSelected : ""}`}>{active && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4L19 7" /></svg>}</span>
                <strong>{ticket.name}</strong>
                {typeof ticket.remaining === "number" && <small className={ticket.remaining > 0 ? styles.tierRemaining : `${styles.tierRemaining} ${styles.tierRemainingEmpty}`}>{ticket.remaining > 0 ? `متبقي ${ticket.remaining}` : "نفدت"}</small>}
                <b>{price(ticket.price)}</b>
              </button>;
            })}
          </div>
        </section>

        <section ref={quantityCardRef} className={styles.quantityCard} aria-label="عدد التذاكر والإجمالي">
          <div className={styles.counter}>
            <button type="button" onPointerDown={(event) => startHold(-1, event)} onPointerUp={stopHold} onPointerCancel={stopHold} onPointerLeave={stopHold} onClick={() => { if (suppressPointerClick.current) { suppressPointerClick.current = false; return; } stepCount(-1); }} disabled={!selectedTicket || count <= 0} aria-label="تقليل العدد">−</button>
            <strong
              className={`${styles.odometer} ${rolling ? (rollDirection === "up" ? styles.rollUp : styles.rollDown) : ""} ${bumpTick ? styles.counterBump : ""}`}
              key={bumpTick}
              role="spinbutton"
              aria-label="عدد التذاكر"
              tabIndex={0}
              aria-valuemin={0}
              aria-valuemax={maxCount}
              aria-valuenow={count}
              onKeyDown={onCounterKeyDown}
            >
              <span className={styles.digitWindow} aria-hidden="true">
                {rolling && <span className={styles.digitOld}>{rollingFrom}</span>}
                <span className={styles.digitNew}>{count}</span>
              </span>
              <span className={styles.counterAccessibleValue}>{count}</span>
            </strong>
            <button type="button" onPointerDown={(event) => startHold(1, event)} onPointerUp={stopHold} onPointerCancel={stopHold} onPointerLeave={stopHold} onClick={() => { if (suppressPointerClick.current) { suppressPointerClick.current = false; return; } stepCount(1); }} disabled={!selectedTicket || count >= maxCount} aria-label="زيادة العدد">+</button>
          </div>
          {selectedTicket && <div className={styles.total}><span>الإجمالي</span><strong key={`${selectedTicket.id}-${count}`} className={styles.totalAmount}>{price(selectedTicket.price * count)}</strong></div>}
        </section>
      </div>

      <button type="button" className={`${styles.bookButton} ${selectedTicket && count > 0 && count <= maxCount ? styles.bookButtonActive : ""}`} disabled={!selectedTicket || count === 0 || count > maxCount} onClick={() => { if (!session?.user) { requestSignIn(); return; } if (!selectedTicket || count === 0) return; const params = new URLSearchParams({ tierId: selectedTicket.id, count: String(count) }); startNavigation(); router.push(`/events/${event.id}/pay?${params.toString()}`); }}>احجز الآن</button>
      </main>
    </>
  );
}
