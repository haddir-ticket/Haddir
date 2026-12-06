import Link from "next/link";
import { Heart } from "lucide-react";
import styles from "./favorites.module.css";

export default function FavoritesPage() {
  return <main className={styles.page} dir="rtl">
    <header className={styles.header}><h1>المفضلة</h1></header>
    <section className={styles.empty}>
      <div className={styles.icon}><Heart /></div>
      <h2>فعالياتك المفضلة</h2>
      <p>احفظ الفعاليات التي تهمك لتجدها هنا لاحقًا.</p>
      <Link href="/">استكشف الفعاليات</Link>
    </section>
  </main>;
}
