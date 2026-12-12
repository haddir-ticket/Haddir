import type { Metadata } from "next";
import Link from "next/link";

import styles from "./not-found.module.css";

/**
 * The page Google used to see as a soft 404: a 404 status with an empty body, a
 * canonical pointing at the home page and two conflicting robots tags. It now
 * says in Arabic what happened, offers the two places worth going, and keeps
 * itself out of the index.
 */
export const metadata: Metadata = {
  title: { absolute: "الصفحة غير موجودة | حاضر" },
  description: "الرابط الذي فتحته غير موجود على حاضر.",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <main className={styles.page} dir="rtl">
      <p className={styles.code} aria-hidden="true">404</p>
      <h1 className={styles.title}>الصفحة غير موجودة</h1>
      <p className={styles.text}>
        الرابط الذي فتحته غير موجود، أو أن الفعالية لم تعد معروضة. تذاكرك المحفوظة تبقى في
        «تذاكري»، ويمكنك الوصول إليها من القائمة.
      </p>
      <div className={styles.actions}>
        <Link className={styles.primary} href="/">الرجوع للرئيسية</Link>
        <Link className={styles.secondary} href="/help">مركز المساعدة</Link>
      </div>
    </main>
  );
}
