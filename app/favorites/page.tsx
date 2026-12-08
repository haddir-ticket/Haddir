"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, CalendarDays, MapPin } from "lucide-react";
import { mockEvents } from "@/data/mock-events";
import { getFavorites } from "@/lib/favorites";
import homeStyles from "@/components/HaddirHome.module.css";
import styles from "./favorites.module.css";

export default function FavoritesPage() {
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);

  useEffect(() => {
    const refresh = () => setFavoriteIds(getFavorites());
    refresh();
    window.addEventListener("haddir:favorites-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("haddir:favorites-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const events = mockEvents.filter((event) => favoriteIds.includes(event.id));

  return <main className={styles.page} dir="rtl">
    {events.length === 0 ? <section className={styles.empty}>
      <div className={styles.icon}><Heart /></div>
      <h2>فعالياتك المفضلة</h2>
      <p>احفظ الفعاليات التي تهمك لتجدها هنا لاحقًا.</p>
      <Link href="/">استكشف الفعاليات</Link>
    </section> : <section className={homeStyles.list}>
      {events.map((event) => <Link className={homeStyles.event} key={event.id} href={`/events/${event.id}`} aria-label={`تفاصيل فعالية ${event.title}`}>
        <div className={homeStyles.thumb} aria-hidden="true">
          <div className={homeStyles.thumbArt}><span>{event.category}</span></div>
          {event.image && <img className={`${homeStyles.thumbImage} ${homeStyles.thumbImageLoaded}`} src={event.image} alt="" loading="lazy" />}
          <span className={homeStyles.thumbNumber}>{String(event.id).padStart(2, "0")}</span>
          <small className={homeStyles.thumbCategory}>{event.category}</small>
        </div>
        <div className={homeStyles.eventInfo}>
          <h3>{event.title}</h3>
          <p><CalendarDays /><span>{event.date} · {event.time}</span></p>
          <p><MapPin /><span>{event.place}</span></p>
          <footer><strong className={event.price === "مجانًا" ? homeStyles.freePrice : homeStyles.price}>{event.price}</strong></footer>
        </div>
      </Link>)}
    </section>}
  </main>;
}
