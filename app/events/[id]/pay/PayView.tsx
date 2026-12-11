"use client";

import { startNavigation } from "@/lib/navigation-signal";
import { useEffect, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, Copy, Check } from "lucide-react";
import type { SupabaseEventItem } from "@/lib/events";
import { price } from "@/lib/format";
import styles from "./pay.module.css";
import ReceiptAttachment from "./ReceiptAttachment";
import PaymentSuccessDialog from "./PaymentSuccessDialog";
import { savePendingBookingNotice } from "@/app/notifications/pending-booking-notice";


export default function PayView({ event, eventId, tierId, count, category, total }: { event: SupabaseEventItem | undefined; eventId: string; tierId: string; count: number; category: string; total: number }) {
  const router = useRouter();
  const { data: session, status: sessionStatus } = useSession();
  const [selectedMethod, setSelectedMethod] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [receipt, setReceipt] = useState<File | null>(null);
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [bookingError, setBookingError] = useState(false);
  const [bookingErrorText, setBookingErrorText] = useState("الفعالية غير موجودة");
  const [bookingNo, setBookingNo] = useState("");
  // A free tier takes no money, so the payment method and the receipt have no
  // job on this screen and must not be asked for.
  const isFree = total === 0;

  useEffect(() => {
    if (!session?.user?.email) return;
    let cancelled = false;
    fetch("/api/bookings", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!cancelled && typeof data?.phone === "string" && /^249[0-9]{9}$/.test(data.phone)) {
          setPhone(data.phone.slice(3));
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [session?.user?.email]);

  useEffect(() => {
    if (!event) return;
    try {
      const saved = sessionStorage.getItem("haddir-payment-method");
      if (!saved) return;
      const data = JSON.parse(saved);
      if (
        data?.eventId === eventId &&
        data?.count === count &&
        data?.category === category &&
        typeof data?.methodId === "string" &&
        event.paymentMethods.some((method) => method.id === data.methodId)
      ) {
        setSelectedMethod(data.methodId);
      }
    } catch {
      // Storage may be unavailable or contain invalid data.
    }
  }, [event, eventId, count, category]);

  useEffect(() => {
    if (!selectedMethod) return;
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
      });
    });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
    };
  }, [selectedMethod]);

  if (!event || bookingError) {
    return <main className={styles.page} dir="rtl"><p className={styles.missing}>{bookingErrorText}</p></main>;
  }

  const activeMethod = selectedMethod
    ? event.paymentMethods.find((method) => method.id === selectedMethod) ?? event.paymentMethods[0]
    : null;
  const accountNumber = activeMethod?.account ?? event.paymentMethods[0]?.account ?? "";
  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.topBar}>
        <button type="button" className={styles.backButton} onClick={() => { startNavigation(); router.push(`/events/${event.id}`); }} aria-label="العودة إلى تفاصيل الفعالية">
          <ArrowRight aria-hidden="true" />
        </button>
        <h1>إتمام الحجز</h1>
        <span className={styles.topSpacer} aria-hidden="true" />
      </header>

      <div className={styles.content}>
        <section className={styles.summaryCard} aria-label="ملخص الحجز">
          <span className={styles.cardEyebrow}>ملخص الحجز</span>
          <h2>{event.title}</h2>
          <div className={styles.summaryRows}>
            <div><span>عدد التذاكر</span><strong>{count}</strong></div>
            <div><span>فئة التذكرة</span><strong>{category}</strong></div>
          </div>
          <div className={styles.totalRow}><span>المبلغ المطلوب</span><strong>{price(total)}</strong></div>
          {isFree && <p className={styles.freeNote}>الدخول مجاني — ما في داعي لطريقة دفع أو إيصال.</p>}
        </section>

        <section className={styles.methodSection}>
          <label className={styles.sectionLabel} htmlFor="booking-phone">رقم الجوال</label>
          <div style={{ display: "flex", alignItems: "center", gap: 10, direction: "ltr" }}>
            <span className={styles.dropdownTrigger} style={{ width: "auto", minWidth: 64, display: "grid", placeItems: "center", fontWeight: 700 }}>249</span>
            <input
              id="booking-phone"
              className={styles.dropdownTrigger}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              dir="ltr"
              style={{ flex: 1, minWidth: 0, textAlign: "left" }}
              value={phone}
              onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 9))}
              placeholder="9 أرقام"
              maxLength={9}
              pattern="[0-9]{9}"
              required
            />
          </div>
        </section>

        {!isFree && <section className={styles.methodSection}>
          <label className={styles.sectionLabel}>طريقة الدفع</label>
          <div className={styles.dropdown}>
            <button type="button" className={styles.dropdownTrigger} aria-haspopup="listbox" aria-expanded={dropdownOpen} onClick={() => setDropdownOpen((open) => !open)}>
              <span className={selectedMethod ? styles.selectedValue : styles.placeholder}>{activeMethod?.bank || "اختر طريقة الدفع"}</span>
              <ChevronDown className={dropdownOpen ? styles.chevronOpen : ""} aria-hidden="true" />
            </button>
            {dropdownOpen && <div className={styles.options} role="listbox" aria-label="طرق الدفع">
              {event.paymentMethods.map((method) => (
                <button type="button" role="option" aria-selected={selectedMethod === method.id} key={method.id} className={selectedMethod === method.id ? styles.optionSelected : ""} onClick={() => {
                  setSelectedMethod(method.id);
                  setDropdownOpen(false);
                  setCopied(false);
                  try {
                    sessionStorage.setItem("haddir-payment-method", JSON.stringify({ eventId, count, category, methodId: method.id }));
                  } catch {
                    // Storage may be unavailable.
                  }
                }}>
                  {method.bank}
                  {selectedMethod === method.id && <Check aria-hidden="true" />}
                </button>
              ))}
            </div>}
          </div>
        </section>}

        {!isFree && selectedMethod && <>
          <section className={styles.transferCard} aria-live="polite">
            <h2>بيانات التحويل</h2>
            <div className={styles.transferService}><span>الخدمة</span><strong>{activeMethod?.bank ?? event.paymentMethods[0]?.bank}</strong></div>
            <div className={styles.accountBlock}>
              <span>رقم الحساب</span>
              <div className={styles.accountNumber}>
                <strong dir="ltr">{accountNumber}</strong>
                <button type="button" className={styles.copyButton} onClick={copyAccount} aria-label="نسخ رقم الحساب">
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  <span>{copied ? "تم النسخ ✓" : "نسخ"}</span>
                </button>
              </div>
            </div>
            <div className={styles.transferService}><span>اسم صاحب الحساب</span><strong>{activeMethod?.beneficiary ?? event.paymentMethods[0]?.beneficiary}</strong></div>
          </section>
          <ReceiptAttachment file={receipt} onChange={setReceipt} />
        </>}
      </div>
      <button type="button" className={`${styles.confirmButton} ${((!isFree && (!selectedMethod || !receipt)) || phone.length !== 9 || submitting || sessionStatus === "loading") ? styles.confirmDisabled : ""}`} disabled={(!isFree && (!selectedMethod || !receipt)) || phone.length !== 9 || submitting || sessionStatus === "loading"} onClick={async () => {
        if ((!isFree && (!selectedMethod || !receipt)) || phone.length !== 9 || submitting) return;
        if (!session?.user?.email) {
          await signIn("google");
          return;
        }
        setSubmitting(true);
        try {
          const form = new FormData();
          form.set("eventId", eventId);
          form.set("tierId", tierId);
          form.set("quantity", String(count));
          form.set("phone", `249${phone}`);
          if (!isFree && selectedMethod) form.set("paymentMethodId", selectedMethod);
          if (!isFree && receipt) form.set("receipt", receipt);
          const response = await fetch("/api/bookings", {
            method: "POST",
            body: form,
          });
          const result = await response.json();
          if (response.status === 401) {
            await signIn("google");
            setSubmitting(false);
            return;
          }
          if (!response.ok || typeof result?.id !== "string" || typeof result?.bookingNo !== "string") {
            if (response.status === 409 && typeof result?.error === "string") setBookingErrorText(result.error);
            else setBookingErrorText("تعذر تأكيد الحجز، حاول مرة أخرى");
            setBookingError(true);
            setSubmitting(false);
            return;
          }
          try {
            sessionStorage.removeItem("haddir-payment-method");
          } catch {
            // Storage may be unavailable.
          }
          setBookingNo(result.bookingNo);
          setSubmitting(false);
          setShowSuccess(true);
        } catch {
          setBookingError(true);
          setSubmitting(false);
        }
      }}>
        {submitting ? <><span className={styles.loadingSpinner} aria-hidden="true" /> جارٍ تأكيد الحجز...</> : !session?.user?.email ? "سجّل الدخول بحساب قوقل" : "تأكيد الحجز"}
      </button>
      {(submitting || showSuccess) && <PaymentSuccessDialog isLoading={submitting} bookingNo={bookingNo} onClose={() => { savePendingBookingNotice(event.title, count, bookingNo ?? undefined); router.push("/notifications"); }} />}
    </main>
  );
}
