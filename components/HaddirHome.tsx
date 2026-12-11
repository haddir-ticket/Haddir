'use client';

import { startNavigation } from "@/lib/navigation-signal";
import { useCallback, useEffect, useRef, useState } from "react";
import { eventsCount } from "@/lib/arabic-count";
import { useRouter } from "next/navigation";
import {
  Search, CalendarDays, MapPin, X
} from "lucide-react";
import type { SupabaseEventItem } from "@/lib/events";
import { homeSuggestions, visibleEvents } from "@/lib/home-suggestions";
import s from "./HaddirHome.module.css";

import EventCard from "./EventCard";
import HaddirDrawer from "./HaddirDrawer";
import PushPrompt from "./PushPrompt";

export default function HaddirHome({ events }: { events: SupabaseEventItem[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [slide, setSlide] = useState(0);
  const [previousSlideIndex, setPreviousSlideIndex] = useState<number | null>(null);
  const [slideDirection, setSlideDirection] = useState<"next" | "previous">("next");
  const [slideAnimating, setSlideAnimating] = useState(false);
  const [paused, setPaused] = useState(false);
  const [featureVisible, setFeatureVisible] = useState(true);
  const [documentVisible, setDocumentVisible] = useState(true);
  const featureRef = useRef<HTMLDivElement>(null);
  const featuredEvents = events.filter((event) => event.featured);
  const featureEvents = featuredEvents.length ? featuredEvents : events;
  const touchStartX = useRef<number | null>(null);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slideTransitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    const node = featureRef.current;
    if (!node || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setFeatureVisible(Boolean(entry?.isIntersecting)));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const updateVisibility = () => setDocumentVisible(document.visibilityState === "visible");
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  const changeFeatureSlide = useCallback((next: number, direction: "next" | "previous") => {
    if (next === slide) return;
    if (slideTransitionTimer.current) clearTimeout(slideTransitionTimer.current);
    setPreviousSlideIndex(slide);
    setSlideDirection(direction);
    setSlideAnimating(true);
    setSlide(next);
    slideTransitionTimer.current = setTimeout(() => {
      setSlideAnimating(false);
      setPreviousSlideIndex(null);
      slideTransitionTimer.current = null;
    }, 450);
  }, [slide]);

  useEffect(() => {
    if (paused || !featureVisible || !documentVisible || featureEvents.length < 2) return;
    const timer = setInterval(() => changeFeatureSlide((slide + 1) % featureEvents.length, "next"), 3000);
    return () => clearInterval(timer);
  }, [paused, featureVisible, documentVisible, changeFeatureSlide]);

  useEffect(() => () => {
    if (slideTransitionTimer.current) clearTimeout(slideTransitionTimer.current);
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  }, []);

  const pauseAndResume = () => {
    setPaused(true);
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), 3500);
  };

  const nextSlide = () => changeFeatureSlide((slide + 1) % featureEvents.length, "next");
  const previousSlide = () => changeFeatureSlide((slide - 1 + featureEvents.length) % featureEvents.length, "previous");

  const onTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
    setPaused(true);
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  };

  const onTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartX.current;
    const end = event.changedTouches[0]?.clientX;
    if (start !== null && end !== undefined) {
      const distance = end - start;
      if (distance < -45) nextSlide();
      if (distance > 45) previousSlide();
    }
    touchStartX.current = null;
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), 3500);
  };

  const featureIds = featureEvents.map((event) => event.id);
  const term = query.trim();
  const searching = term.length > 0;
  const items = visibleEvents(events, term, featureIds);
  const chips = homeSuggestions(events);
  const current = featureEvents[slide];
  if (!current) return <><main className={s.page} dir="rtl"><p style={{ padding: "64px 24px", textAlign: "center", color: "var(--text-muted)" }}>لا توجد فعاليات حالياً</p></main><HaddirDrawer /></>;

  return (
    <main className={s.page}>

      <PushPrompt />

      <section>
        <div className={s.heading}>
          <div><small>لا تفوّت لحظتك</small><h1><span>رائج الآن</span><span className={s.trendDot} aria-hidden="true" /></h1></div>
          <a href="#events">كل الفعاليات ‹</a>
        </div>
        <div
          ref={featureRef}
          className={s.feature}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          aria-roledescription="carousel"
          aria-label="الفعاليات الرائجة"
          role="link"
          tabIndex={0}
          onClick={() => { startNavigation(); router.push(`/events/${current.id}`); }}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); startNavigation(); router.push(`/events/${current.id}`); } }}
        >
          <div key={`current-${slide}`} className={`${s.featureContent} ${slideAnimating ? s.featureContentEnter : ""} ${slideDirection === "next" ? s.featureEnterNext : s.featureEnterPrevious}`}>
            {current.image && <img className={s.featureImage} src={current.image} alt="" aria-hidden="true" />}
            {current.image && <div className={s.featureShade} aria-hidden="true" />}
            <div className={s.art}><span>Haddir / حاضر</span><b>0{slide + 1}</b></div>
            <div className={s.featureText}>
              <label>{current.category}</label>
              <h2>{current.title}</h2>
              <p><CalendarDays /> {current.date} · {current.time}</p>
              <p><MapPin /> {current.place}</p>
              <strong>{current.price}</strong>
            </div>
          </div>
          {slideAnimating && previousSlideIndex !== null && <div className={`${s.featureContent} ${s.featureContentExit} ${slideDirection === "next" ? s.featureExitNext : s.featureExitPrevious}`} aria-hidden="true">
            {featureEvents[previousSlideIndex].image && <img className={s.featureImage} src={featureEvents[previousSlideIndex].image} alt="" aria-hidden="true" />}
            {featureEvents[previousSlideIndex].image && <div className={s.featureShade} aria-hidden="true" />}
            <div className={s.art}><span>Haddir / حاضر</span><b>0{previousSlideIndex + 1}</b></div>
            <div className={s.featureText}>
              <label>{featureEvents[previousSlideIndex].category}</label>
              <h2>{featureEvents[previousSlideIndex].title}</h2>
              <p><CalendarDays /> {featureEvents[previousSlideIndex].date} · {featureEvents[previousSlideIndex].time}</p>
              <p><MapPin /> {featureEvents[previousSlideIndex].place}</p>
              <strong>{featureEvents[previousSlideIndex].price}</strong>
            </div>
          </div>}
          <div className={s.dots}>
            {featureEvents.map((event, i) => (
              <button key={event.id} className={i === slide ? s.activeDot : s.dot}
                onClick={(event) => { event.stopPropagation(); changeFeatureSlide(i, i > slide ? "next" : "previous"); pauseAndResume(); }}
                aria-label={`الشريحة ${i + 1}`} aria-current={i === slide ? "true" : undefined} />
            ))}
          </div>
        </div>
      </section>

      <section className={s.search}>
        <label><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن فعالية أو مكان..." />{query && <button onClick={() => setQuery("")}><X /></button>}</label>
        {chips.length > 0 && (
          <div className={s.filters}>
            اقتراحات:
            {chips.map((chip) => (
              <button key={chip} onClick={() => setQuery(chip)} aria-pressed={term === chip}>{chip}</button>
            ))}
          </div>
        )}
      </section>

      <section id="events">
        <div className={s.heading}><div><small>خطّط لوقتك</small><h2>بقية الفعاليات</h2></div><small>{eventsCount(items.length)}</small></div>
        {items.length === 0 && (
          <p className={s.listEmpty}>
            {searching ? "ما في فعالية تطابق «" + term + "»" : "كل الفعاليات معروضة في الأعلى"}
          </p>
        )}
        <div className={s.list}>
          {items.map((e) => <EventCard key={e.id} event={e} index={events.indexOf(e) + 1} />)}
        </div>      </section>

      <footer className={s.footer}>حاضر... خليك حاضر</footer>


      <HaddirDrawer />
    </main>
  );
}
