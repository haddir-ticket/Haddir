"use client";
import { CheckCircle2 } from "lucide-react";
import styles from "./pay.module.css";

type Props = { onClose: () => void };
export default function PaymentSuccessDialog({ onClose }: Props) {
  return <div className={styles.dialogBackdrop} role="presentation">
    <section className={styles.successDialog} role="dialog" aria-modal="true" aria-labelledby="payment-success-title">
      <div className={styles.successIcon}><CheckCircle2 aria-hidden="true" /></div>
      <h2 id="payment-success-title">تم إكمال الحجز</h2>
      <p>سيصلكم التذكرة بعد مراجعة طلب الحجز والتأكد من الدفع.</p>
      <button type="button" className={styles.dialogButton} onClick={onClose}>العودة للرئيسية</button>
    </section>
  </div>;
}
