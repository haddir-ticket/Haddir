"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { CalendarDays, MapPin, ChevronRight, Ticket } from "lucide-react";
import { mockEvents } from "@/data/mock-events";
import styles from "./event-detail.module.css";

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const event = mockEvents.find((item) => item.id === Number(params.id));
  if (!event) notFound();

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.header}>
        <Link href="/" className={styles.back}><ChevronRight /> العودة للفعاليات</Link>
        <b>حاضر</b>
      </header>
      <section className={styles.hero}>
        <div className={styles.art}><Ticket /></div>
        <small>{event.category}</small>
        <h1>{event.title}</h1>
      </section>
      <section className={styles.details}>
        <p><CalendarDays /> <span>{event.date} · {event.time}</span></p>
        <p><MapPin /> <span>{event.place}</span></p>
        <div className={styles.bottom}>
          <strong className={event.price === "مجانًا" ? styles.free : ""}>{event.price}</strong>
          <button type="button">احجز مكانك</button>
        </div>
      </section>
      <p className={styles.note}>تفاصيل الفعالية ومعلومات الحجز ستظهر هنا.</p>
    </main>
  );
}
