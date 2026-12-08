"use client";

import styles from "./pay.module.css";

export default function HourglassLoader() {
  return (
    <div className={styles.hourglassWrap} role="status" aria-label="جارٍ تأكيد الحجز">
      <div className={styles.hourglass} aria-hidden="true">
        <span className={styles.hourglassTop} />
        <span className={styles.hourglassBottom} />
        <span className={styles.hourglassStream} />
        <span className={styles.hourglassFrame} />
      </div>
    </div>
  );
}
