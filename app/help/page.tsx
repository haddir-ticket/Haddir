"use client";

import { startNavigation } from "@/lib/navigation-signal";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown, Facebook, Music2, Mail } from "lucide-react";
import styles from "./help.module.css";

const questions = [
  { question: "كيف أحجز تذكرة؟", answer: "اختر الفعالية، حدد عدد التذاكر والفئة، ثم اضغط على متابعة وأكمل الدفع." },
  { question: "كيف أدفع عن طريق بنكك؟", answer: "حوّل المبلغ إلى رقم الحساب الظاهر في صفحة الدفع، ثم أرفق صورة إشعار التحويل واضغط تأكيد الحجز." },
  { question: "ماذا يعني في انتظار الموافقة؟", answer: "يعني أننا استلمنا طلبك وجارٍ مراجعة الدفع. ستصلك التذكرة بعد المراجعة." },
  { question: "أين أجد حجوزاتي؟", answer: "من صفحة الإشعارات ومن صفحة تذاكري." },
  { question: "أرسلت التحويل ولم تصلني التذكرة", answer: "تواصل معنا عبر الروابط أدناه وأرسل صورة إشعار التحويل." },
];

export default function HelpPage() {
  const router = useRouter();
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.header}>
        <button type="button" className={styles.backButton} onClick={() => { startNavigation(); router.push("/"); }} aria-label="العودة للرئيسية">
          <ArrowRight aria-hidden="true" />
          <span>العودة للرئيسية</span>
        </button>
        <h1>مركز المساعدة</h1>
      </header>

      <section className={styles.section} aria-labelledby="faq-heading">
        <h2 id="faq-heading">أسئلة شائعة</h2>
        <div className={styles.faqList}>
          {questions.map((item, index) => {
            const isOpen = expanded === index;
            const answerId = `help-answer-${index}`;
            return (
              <article className={styles.faqItem} key={item.question}>
                <button
                  type="button"
                  className={styles.question}
                  aria-expanded={isOpen}
                  aria-controls={answerId}
                  onClick={() => setExpanded(isOpen ? null : index)}
                >
                  <span>{item.question}</span>
                  <ChevronDown className={isOpen ? styles.chevronOpen : ""} aria-hidden="true" />
                </button>
                {isOpen && <p className={styles.answer} id={answerId}>{item.answer}</p>}
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="contact-heading">
        <h2 id="contact-heading">تواصل معنا</h2>
        <div className={styles.contactList}>
          <a className={styles.contactLink} href="https://www.facebook.com/haddir.ticket" target="_blank" rel="noopener noreferrer">
            <Facebook aria-hidden="true" /><span>فيسبوك</span>
          </a>
          <a className={styles.contactLink} href="https://www.tiktok.com/@haddir.ticket" target="_blank" rel="noopener noreferrer">
            <Music2 aria-hidden="true" /><span>تيك توك</span>
          </a>
          <a className={styles.contactLink} href="mailto:haddir.ticket@gmail.com">
            <Mail aria-hidden="true" /><span>البريد الإلكتروني</span>
          </a>
        </div>
      </section>

      <section className={styles.section} aria-labelledby="policies-heading">
        <h2 id="policies-heading">السياسات</h2>
        <div className={styles.contactList}>
          <a className={styles.contactLink} href="/terms">الشروط والأحكام</a>
          <a className={styles.contactLink} href="/privacy">سياسة الخصوصية</a>
        </div>
      </section>
    </main>
  );
}
