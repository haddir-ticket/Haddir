'use client';

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell, Search, CalendarDays, MapPin, Ticket,
  ChevronLeft, X, ArrowLeft, LogIn, Settings, CircleHelp,  Music2,
  Bookmark, SlidersHorizontal, CalendarCheck, Sparkles, Wrench, Palette, ShoppingBag
} from "lucide-react";
import { mockEvents } from "@/data/mock-events";
import s from "./HaddirHome.module.css";

function CategoryIcon({ category }: { category: string }) {
  if (category.includes("موسيقى")) return <Music2 />;
  if (category.includes("ورشة")) return <Wrench />;
  if (category.includes("معرض")) return <Palette />;
  if (category.includes("سوق")) return <ShoppingBag />;
  return <Sparkles />;
}

function EventThumb({ event }: { event: (typeof mockEvents)[number] }) {
  const [loaded, setLoaded] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const thumbRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = thumbRef.current;
    if (!node || !("IntersectionObserver" in window)) {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setIsVisible(Boolean(entry?.isIntersecting)), { rootMargin: "100px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={thumbRef} data-visible={isVisible} className={s.thumb} aria-hidden="true">
    <div className={s.thumbArt}><CategoryIcon category={event.category} /></div>
    {event.image && !loaded && <span className={s.thumbSkeleton} />}
    {event.image && <img className={`${s.thumbImage} ${loaded ? s.thumbImageLoaded : ""}`} src={event.image} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} />}
    <span className={s.thumbNumber}>{String(event.id).padStart(2, "0")}</span>
    <small className={s.thumbCategory}>{event.category}</small>
  </div>;
}
type DemoRole = "attendee" | "organizer" | "artist" | "venue";

const role = "organizer" satisfies DemoRole;

const roleActions: { role: DemoRole; label: string; icon: typeof CalendarCheck }[] = [
  { role: "attendee", label: "تذاكري", icon: Ticket },
  { role: "organizer", label: "إدارة فعالياتي", icon: CalendarCheck },
  { role: "artist", label: "ملف الفنان", icon: Music2 },
  { role: "venue", label: "إدارة المكان", icon: Settings },
];

const menuItems = [
  { label: "تذاكري", icon: Ticket, href: "/tickets" },
  { label: "المفضلة", icon: Bookmark, href: "/favorites" },
  { label: "الإشعارات", icon: Bell, href: "/notifications" },
  { label: "الإعدادات", icon: SlidersHorizontal, href: "" },
  { label: "مركز المساعدة", icon: CircleHelp, href: "" },
];

export default function HaddirHome() {
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [drawerClosing, setDrawerClosing] = useState(false);
  const drawerTouchStartX = useRef<number | null>(null);
  const drawerCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [query, setQuery] = useState("");
  const [slide, setSlide] = useState(0);
  const [previousSlideIndex, setPreviousSlideIndex] = useState<number | null>(null);
  const [slideDirection, setSlideDirection] = useState<"next" | "previous">("next");
  const [slideAnimating, setSlideAnimating] = useState(false);
  const [paused, setPaused] = useState(false);
  const [featureVisible, setFeatureVisible] = useState(true);
  const [documentVisible, setDocumentVisible] = useState(true);
  const featureRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slideTransitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const toggleDrawer = () => {
      if (drawer) closeDrawer();
      else {
        setDrawerClosing(false);
        setDrawer(true);
        window.dispatchEvent(new CustomEvent("haddir:drawer-state", { detail: true }));
      }
    };
    window.addEventListener("haddir:toggle-drawer", toggleDrawer);
    return () => window.removeEventListener("haddir:toggle-drawer", toggleDrawer);
  }, [drawer, drawerClosing]);

  useEffect(() => {
    if (!drawer) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawer]);

  const closeDrawer = () => {
    if (!drawer || drawerClosing) return;
    setDrawerClosing(true);
    window.dispatchEvent(new CustomEvent("haddir:drawer-state", { detail: false }));
    if (drawerCloseTimer.current) clearTimeout(drawerCloseTimer.current);
    drawerCloseTimer.current = setTimeout(() => {
      setDrawer(false);
      setDrawerClosing(false);
    }, 240);
  };

  const onDrawerTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    drawerTouchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const onDrawerTouchEnd = (event: React.TouchEvent<HTMLElement>) => {
    const start = drawerTouchStartX.current;
    const end = event.changedTouches[0]?.clientX;
    if (start !== null && end !== undefined && end - start > 65) closeDrawer();
    drawerTouchStartX.current = null;
  };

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
    if (paused || !featureVisible || !documentVisible || mockEvents.length < 2) return;
    const timer = setInterval(() => changeFeatureSlide((slide + 1) % mockEvents.length, "next"), 3000);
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

  const nextSlide = () => changeFeatureSlide((slide + 1) % mockEvents.length, "next");
  const previousSlide = () => changeFeatureSlide((slide - 1 + mockEvents.length) % mockEvents.length, "previous");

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

  const items = mockEvents.filter((e) => (e.title + e.category + e.place).includes(query));
  const current = mockEvents[slide];

  return (
    <main className={s.page}>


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
          onClick={() => router.push(`/events/${current.id}`)}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); router.push(`/events/${current.id}`); } }}
        >
          <div key={`current-${slide}`} className={`${s.featureContent} ${slideAnimating ? s.featureContentEnter : ""} ${slideDirection === "next" ? s.featureEnterNext : s.featureEnterPrevious}`}>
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
            <div className={s.art}><span>Haddir / حاضر</span><b>0{previousSlideIndex + 1}</b></div>
            <div className={s.featureText}>
              <label>{mockEvents[previousSlideIndex].category}</label>
              <h2>{mockEvents[previousSlideIndex].title}</h2>
              <p><CalendarDays /> {mockEvents[previousSlideIndex].date} · {mockEvents[previousSlideIndex].time}</p>
              <p><MapPin /> {mockEvents[previousSlideIndex].place}</p>
              <strong>{mockEvents[previousSlideIndex].price}</strong>
            </div>
          </div>}
          <div className={s.dots}>
            {mockEvents.map((event, i) => (
              <button key={event.id} className={i === slide ? s.activeDot : s.dot}
                onClick={(event) => { event.stopPropagation(); changeFeatureSlide(i, i > slide ? "next" : "previous"); pauseAndResume(); }}
                aria-label={`الشريحة ${i + 1}`} aria-current={i === slide ? "true" : undefined} />
            ))}
          </div>
        </div>
      </section>

      <section className={s.search}>
        <label><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن فعالية أو مكان..." />{query && <button onClick={() => setQuery("")}><X /></button>}</label>
        <div className={s.filters}>اقتراحات: <button onClick={() => setQuery("موسيقى")}>موسيقى</button><button onClick={() => setQuery("ورشة")}>ورش</button><button onClick={() => setQuery("الخرطوم")}>الخرطوم</button></div>
      </section>

      <section id="events">
        <div className={s.heading}><div><small>خطّط لوقتك</small><h2>بقية الفعاليات</h2></div><small>{items.length} فعاليات</small></div>
        <div className={s.list}>
          {items.map((e) => (
            <Link className={s.event} key={e.id} href={`/events/${e.id}`} prefetch aria-label={`تفاصيل فعالية ${e.title}`}>
              <EventThumb event={e} />
              <div className={s.eventInfo}>
                <h3>{e.title}</h3>
                <p><CalendarDays /> <span>{e.date} · {e.time}</span></p><p><MapPin /> <span>{e.place}</span></p>
                <footer><strong className={e.price === "مجانًا" ? s.freePrice : s.price}>{e.price}</strong></footer>
              </div>
            </Link>
          ))}
        </div>      </section>

      <footer className={s.footer}>حاضر... خليك حاضر</footer>


      {drawer && typeof document !== "undefined" && createPortal((
        <div className={`${s.layer} ${drawerClosing ? s.layerClosing : ""}`}>
          <button className={s.scrim} onClick={closeDrawer} aria-label="إغلاق" />
          <aside className={`${s.drawer} ${drawerClosing ? s.drawerClosing : ""}`} dir="rtl" onTouchStart={onDrawerTouchStart} onTouchEnd={onDrawerTouchEnd} onTouchCancel={onDrawerTouchEnd}>
            <header><b className={s.drawerBrand}>حاضر <span /></b><button className={`${s.icon} ${s.drawerClose}`} onClick={closeDrawer} aria-label="إغلاق القائمة"><ArrowLeft /></button></header>
            <div className={s.drawerIntro}><h3>أهلًا بك في حاضر</h3><p>اكتشف فعاليات تجمعنا</p></div>
            <button className={s.loginButton}><LogIn /> تسجيل الدخول / إنشاء حساب</button>
            <div className={s.drawerGroup}>
              {menuItems.map(({ label, icon: Icon, href }, i) => <button className={`${s.drawerLink} ${s.drawerItem}`} style={{ "--stagger": `${i * 40}ms` } as React.CSSProperties} key={label} onClick={href ? () => { closeDrawer(); router.push(href); } : undefined}><Icon />{label}<ChevronLeft className={s.linkArrow} /></button>)}
            </div>
            <div className={s.drawerGroup}>
              {roleActions.filter((action) => action.role === role).map(({ label, icon: Icon }, i) => <button className={`${s.drawerLink} ${s.drawerItem}`} style={{ "--stagger": `${(menuItems.length + i) * 40}ms` } as React.CSSProperties} key={label}><Icon />{label}<Sparkles className={s.linkArrow} /></button>)}
            </div>
            <footer className={s.drawerFooter}>
              <strong>حاضر... خليك حاضر</strong>
              <small>© <a href="https://haddir.net" target="_blank" rel="noopener noreferrer" style={{ color: "inherit", textDecoration: "none" }}>haddir.net</a> 2026</small>
            </footer>
          </aside>
        </div>
      ), document.body)}
    </main>
  );
}
