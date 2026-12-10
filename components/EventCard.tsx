"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, MapPin, Music2, Palette, ShoppingBag, Sparkles, Wrench } from "lucide-react";
import type { SupabaseEventItem } from "@/lib/events";
import s from "./HaddirHome.module.css";

type EventItem = SupabaseEventItem;

function CategoryIcon({ category }: { category: string }) {
  if (category.includes("موسيقى")) return <Music2 />;
  if (category.includes("ورشة")) return <Wrench />;
  if (category.includes("معرض")) return <Palette />;
  if (category.includes("سوق")) return <ShoppingBag />;
  return <Sparkles />;
}

function EventThumb({ event, index }: { event: EventItem; index: number }) {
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
    {event.image && <img ref={(node) => { if (node && node.complete && !loaded) setLoaded(true); }} className={s.thumbImage + (loaded ? " " + s.thumbImageLoaded : "")} src={event.image} alt="" loading="lazy" decoding="async" onLoad={() => setLoaded(true)} />}
    <span className={s.thumbNumber}>{String(index).padStart(2, "0")}</span>
    <small className={s.thumbCategory}>{event.category}</small>
  </div>;
}

export default function EventCard({ event, index }: { event: EventItem; index: number }) {
  return <Link className={s.event} href={`/events/${event.id}`} prefetch aria-label={`تفاصيل فعالية ${event.title}`}>
    <EventThumb event={event} index={index} />
    <div className={s.eventInfo}>
      <h3>{event.title}</h3>
      <p><CalendarDays /> <span>{event.date} · {event.time}</span></p><p><MapPin /> <span>{event.place}</span></p>
      <footer><strong className={event.price === "مجانًا" ? s.freePrice : s.price}>{event.price}</strong></footer>
    </div>
  </Link>;
}
