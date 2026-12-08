"use client";
import { CheckCircle2 } from "lucide-react";
import HourglassLoader from "./HourglassLoader";
import styles from "./pay.module.css";

type Props = { onClose: () => void; isLoading: boolean; eventName: string; ticketCount: number };
export default function PaymentSuccessDialog({ onClose, isLoading, eventName, ticketCount }: Props) {
  return <div className={styles.dialogBackdrop} role="presentation">
    <section className={styles.successDialog} role="dialog" aria-modal="true" aria-labelledby="payment-success-title">
      {isLoading ? <>
        <HourglassLoader />
        <p id="payment-success-title" className={styles.paymentLoadingText}>جارٍ تأكيد الحجز...</p>
      </> : <>
        <div className={styles.successIcon}><CheckCircle2 aria-hidden="true" /></div>
        <h2 id="payment-success-title">تم إكمال الحجز</h2>
        <p>سيصلكم التذكرة بعد مراجعة طلب الحجز والتأكد من الدفع.</p>
        <button type="button" className={styles.dialogButton} onClick={onClose}>موافق</button>
      </>}
    </section>
  </div>;
}
