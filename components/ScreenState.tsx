"use client";

import type { ReactNode } from "react";

import HourglassLoader from "@/components/HourglassLoader";
import type { ResourceStatus } from "@/lib/use-resource";

import styles from "./ScreenState.module.css";

type Props = {
  status: ResourceStatus;
  error?: string | null;
  onRetry?: () => void;
  label?: string;
  children?: ReactNode;
};

/** Full-area loading and error states. Used when a screen has nothing to show yet. */
export default function ScreenState({ status, error, onRetry, label = "جارٍ التحميل…", children }: Props) {
  if (status === "loading") {
    return (
      <div className={styles.wrap} role="status" aria-live="polite">
        <HourglassLoader size={64} />
        <p className={styles.label}>{label}</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className={styles.wrap}>
        <div className={styles.card} role="alert">
          <strong>تعذّر تحميل البيانات</strong>
          <p>{error || "تأكد من الاتصال ثم حاول مرة أخرى."}</p>
          {onRetry ? (
            <button type="button" className={styles.retry} onClick={onRetry}>
              إعادة المحاولة
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

/** Compact version for a block inside a page that already has its own chrome. */
export function InlineState({ status, error, onRetry, label = "جارٍ التحميل…" }: Omit<Props, "children">) {
  if (status === "loading") {
    return (
      <div className={styles.inline} role="status" aria-live="polite">
        <HourglassLoader size={44} />
        <span>{label}</span>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className={styles.inline} role="alert">
        <span>{error || "تعذّر تحميل البيانات"}</span>
        {onRetry ? (
          <button type="button" className={styles.retrySmall} onClick={onRetry}>
            إعادة المحاولة
          </button>
        ) : null}
      </div>
    );
  }
  return null;
}
