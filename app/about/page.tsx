"use client";

import styles from "@/components/HaddirHome.module.css";

export default function AboutPage() {
  return <main className={styles.page} dir="rtl">
    <section className={styles.aboutContent}>
      <h1 className={styles.aboutTitle}>حاضر</h1>
      <p className={styles.aboutParagraph}>منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها.</p>
      <p className={styles.aboutParagraph}>بنساعدك تلقى الفعاليات الي تهمك وتحجز تذكرتك من تلفونك في دقايق، وتدخل بالـ QR من غير زحمة ولا ورق.</p>
      <p className={styles.aboutParagraph}>حاضر، تحجز وتحضر.</p>
    </section>
  </main>;
}
