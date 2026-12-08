"use client";

import styles from "./pay.module.css";

export default function HourglassLoader() {
  return (
    <div className={styles.hourglassWrap} role="status" aria-label="جارٍ تأكيد الحجز">
      <svg className={styles.hourglass} viewBox="0 0 72 72" aria-hidden="true">
        <defs>
          <clipPath id="hourglassSandClip">
            <path d="M20 13H52C52 22 45 28 38 35C36 37 36 37 38 39C45 46 52 52 52 59H20C20 52 27 46 34 39C36 37 36 37 34 35C27 28 20 22 20 13Z" />
          </clipPath>
        </defs>
        <g clipPath="url(#hourglassSandClip)">
          <path className={styles.hourglassTopSand} d="M17 10H55V34L36 38L17 34Z" />
          <path className={styles.hourglassBottomSand} d="M17 38L29 41Q36 45 43 41L55 38V63H17Z" />
          <path className={styles.hourglassStream} d="M36 34V41" />
        </g>
        <path className={styles.hourglassGlass} d="M18 12C18 22 27 28 34 35C36 37 36 37 34 39C27 46 18 52 18 60M54 12C54 22 45 28 38 35C36 37 36 37 38 39C45 46 54 52 54 60" />
        <path className={styles.hourglassCap} d="M14 10H58M14 62H58" />
      </svg>
    </div>
  );
}
