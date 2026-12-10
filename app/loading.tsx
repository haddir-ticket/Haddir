import HourglassLoader from "@/components/HourglassLoader";
import styles from "@/components/NavigationProgress.module.css";

export default function Loading() {
  return (
    <div className={styles.routeLoading} role="status" aria-label="جارٍ التحميل">
      <HourglassLoader size={64} />
      <p className={styles.label}>جارٍ التحميل…</p>
    </div>
  );
}
