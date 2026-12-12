"use client";

import styles from "./about.module.css";

/**
 * The one page that explains the product in words a search engine can read, so
 * it answers the questions a new visitor actually has: how a booking works, who
 * it is for, and how to reach the people behind it.
 */
export default function AboutPage() {
  return <main className={styles.page} dir="rtl">
    <section className={styles.aboutContent}>
      <h1 className={styles.aboutTitle}>حاضر</h1>
      <p className={styles.aboutParagraph}>منصة حجز تذاكر الفعاليات في السودان، الأولى من نوعها.</p>
      <p className={styles.aboutParagraph}>بنساعدك تلقى الفعاليات الي تهمك وتحجز تذكرتك من تلفونك في دقايق، وتدخل بالـ QR من غير زحمة ولا ورق.</p>

      <h2 className={styles.aboutHeading}>كيف تحجز تذكرتك</h2>
      <ol className={styles.aboutList}>
        <li>اختر الفعالية من الرئيسية، وشوف مكانها وتاريخها وفئات التذاكر وأسعارها.</li>
        <li>حدد الفئة وعدد التذاكر.</li>
        <li>حوّل المبلغ بالتحويل البنكي على الحساب الظاهر في صفحة الدفع، وارفع صورة إشعار التحويل.</li>
        <li>بعد المراجعة توصلك التذكرة، وتلاقيها في «تذاكري» مع رمز QR تدخل بيه من البوابة.</li>
      </ol>

      <h2 className={styles.aboutHeading}>للمنظّمين</h2>
      <p className={styles.aboutParagraph}>لو عندك فعالية وعايز تبيع تذاكرها أونلاين، تواصل معانا: ننشر الفعالية بصفحتها وتفاصيلها، ونتابع معاك الحجوزات والمبيعات والتذاكر المباعة.</p>

      <h2 className={styles.aboutHeading}>التواصل</h2>
      <p className={styles.aboutParagraph}>واتساب: ‎+249 96 656 3743 — البريد: haddir.ticket@gmail.com</p>
      <p className={styles.aboutParagraph}>حاضر، تحجز وتحضر.</p>
    </section>
  </main>;
}
