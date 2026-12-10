"use client";

import { startNavigation } from "@/lib/navigation-signal";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import styles from "./LegalPage.module.css";

type LegalPageProps = {
  title: string;
  entries: string[];
};

export default function LegalPage({ title, entries }: LegalPageProps) {
  const router = useRouter();

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.header}>
        <button type="button" className={styles.backButton} onClick={() => { startNavigation(); router.push("/"); }} aria-label="العودة للرئيسية">
          <ArrowRight aria-hidden="true" />
          <span>العودة للرئيسية</span>
        </button>
        <h1>{title}</h1>
      </header>

      <section className={styles.content} aria-label={title}>
        {entries.map((entry) => <p className={styles.entry} key={entry}>{entry}</p>)}
      </section>

      <p className={styles.updated}>آخر تحديث: 8 ديسمبر 2026</p>
    </main>
  );
}
