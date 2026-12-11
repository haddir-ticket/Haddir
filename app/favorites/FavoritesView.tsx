"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import type { SupabaseEventItem } from "@/lib/events";
import { getFavorites } from "@/lib/favorites";
import { fetchFavorites } from "@/lib/favorites-api";
import { useSession } from "next-auth/react";
import EventCard from "@/components/EventCard";
import styles from "./favorites.module.css";

export default function FavoritesView({ events }: { events: SupabaseEventItem[] }) {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  const { status: sessionStatus } = useSession();

  useEffect(() => {
    if (sessionStatus !== "authenticated") return;
    let live = true;
    void fetchFavorites().then((ids) => { if (live) setFavoriteIds(ids); });
    return () => { live = false; };
  }, [sessionStatus]);

  useEffect(() => {
    if (sessionStatus === "authenticated") return;
    const refresh = () => setFavoriteIds(getFavorites());
    refresh();
    window.addEventListener("haddir:favorites-changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("haddir:favorites-changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [sessionStatus]);

  const favorites = events.filter((event) => favoriteIds.includes(event.id));

  return <main className={styles.page} dir="rtl">
    {favorites.length === 0 ? <section className={styles.empty}>
      <div className={styles.icon}><Heart /></div>
      <h2>فعالياتك المفضلة</h2>
      <p>احفظ الفعاليات التي تهمك لتجدها هنا لاحقًا.</p>
      <Link href="/">استكشف الفعاليات</Link>
    </section> : <section className={styles.list}>
      {favorites.map((event) => <EventCard key={event.id} event={event} index={events.indexOf(event) + 1} />)}
    </section>}
  </main>;
}
