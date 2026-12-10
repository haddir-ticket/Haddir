"use client";
import { CheckCircle2 } from "lucide-react";
import HourglassLoader from "@/components/HourglassLoader";
import styles from "./pay.module.css";

type Props = { onClose: () => void; isLoading: boolean; bookingNo: string };
export default function PaymentSuccessDialog({ onClose, isLoading, bookingNo }: Props) {
  return <div className={styles.dialogBackdrop} role="presentation">
    <section className={styles.successDialog} role="dialog" aria-modal="true" aria-labelledby="payment-success-title">
      {isLoading ? <>
        <HourglassLoader />
        <p id="payment-success-title" className={styles.paymentLoadingText}>جارٍ تأكيد الحجز...</p>
      </> : <>
        <div className={styles.successIcon}><CheckCircle2 aria-hidden="true" /></div>
        <h2 id="payment-success-title">تم إكمال الحجز</h2>
        <p>تم استلام طلبك، وستصلك التذكرة بعد مراجعة الدفع.</p>
        <p dir="ltr">{bookingNo}</p>
        <button type="button" className={styles.dialogButton} onClick={onClose}>موافق</button>
      </>}
    </section>
  </div>;
}
