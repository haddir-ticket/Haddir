"use client";

import { useParams, notFound } from "next/navigation";
import { ROLE_UI, type TestRole } from "@/lib/test-role";
import styles from "./role.module.css";

const PLACEHOLDER_TEXT: Record<Exclude<TestRole, "normal-user">, string> = {
  owner: "ستتيح هذه الصفحة إدارة المنصة ومتابعة إعداداتها العامة.",
  "admin-supervisor": "ستتيح هذه الصفحة إدارة المنصة ومتابعة إعداداتها العامة.",
  "event-supervisor": "ستتيح هذه الصفحة مراجعة الحجوزات ومتابعة حالتها.",
  organizer: "ستتيح هذه الصفحة مسح التذاكر والتحقق من صلاحيتها عند الدخول.",
  advertiser: "ستتيح هذه الصفحة متابعة الحملات الإعلانية ونتائجها.",
};

export default function RolePlaceholderPage() {
  const params = useParams<{ role: string }>();
  const role = params.role as TestRole;
  const roleUi = ROLE_UI[role];

  if (!roleUi || role === "normal-user") notFound();

  return (
    <main className={styles.page} dir="rtl">
      <section className={styles.card}>
        <h1>{roleUi.label}</h1>
        <p>{PLACEHOLDER_TEXT[role]}</p>
        <span className={styles.tag}>واجهة تجريبية فقط</span>
      </section>
    </main>
  );
}
