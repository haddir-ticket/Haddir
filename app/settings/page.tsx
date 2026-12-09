"use client";

import { useEffect, useState } from "react";
import { Check, Moon, Sun, Monitor, Bell, Heart, UserRound, Info, ExternalLink, ShieldCheck } from "lucide-react";
import { TEST_ROLES, getTestRole, setTestRole, type TestRole } from "@/lib/test-role";
import { applyThemeMode, CONTACT_URL, defaultSettings, getSettings, saveSettings, type HaddirSettings, type ThemeMode } from "@/lib/settings";
import styles from "./settings.module.css";

const APP_VERSION = "0.1.0";

export default function SettingsPage() {
  const [settings, setSettings] = useState<HaddirSettings>(defaultSettings);
  const [saved, setSaved] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [testRole, setTestRoleState] = useState<TestRole>("normal-user");

  useEffect(() => {
    const current = getSettings();
    setSettings(current);
    setTestRoleState(getTestRole());
    applyThemeMode(current.theme);
  }, []);

  const update = (patch: Partial<HaddirSettings>) => {
    const next = saveSettings(patch);
    setSettings(next);
    setSaved(false);
  };

  const changeTestRole = (role: TestRole) => {
    setTestRoleState(role);
    setTestRole(role);
    window.dispatchEvent(new CustomEvent("haddir:test-role", { detail: role }));
  };

  const changeTheme = (theme: ThemeMode) => {
    update({ theme });
    applyThemeMode(theme);
    window.dispatchEvent(new CustomEvent("haddir:theme-mode", { detail: theme }));
  };

  const saveProfile = () => {
    if (settings.phone && !/^\d{9}$/.test(settings.phone)) {
      setPhoneError("أدخل 9 أرقام بعد +249.");
      return;
    }
    setPhoneError("");
    saveSettings({ name: settings.name.trim(), phone: settings.phone });
    setSaved(true);
  };

  return (
    <main className={styles.page} dir="rtl">
      <header className={styles.pageHeader}>
        <h1>الإعدادات</h1>
        <p>خصص تجربتك في حاضر</p>
      </header>

      <section className={styles.card} aria-labelledby="profile-heading">
        <div className={styles.cardHeading}><span className={styles.headingIcon}><UserRound /></span><h2 id="profile-heading">الملف الشخصي</h2></div>
        <label className={styles.field}>الاسم
          <input value={settings.name} onChange={(e) => { setSettings({ ...settings, name: e.target.value }); setSaved(false); }} placeholder="اكتب اسمك" maxLength={70} />
        </label>
        <label className={styles.field}>رقم الهاتف
          <span className={styles.phoneInput} dir="ltr"><span>+249</span><input inputMode="numeric" autoComplete="tel-national" value={settings.phone} onChange={(e) => { const value = e.target.value.replace(/\D/g, "").slice(0, 9); setSettings({ ...settings, phone: value }); setPhoneError(""); setSaved(false); }} placeholder="123456789" maxLength={9} /></span>
          {phoneError && <small className={styles.error}>{phoneError}</small>}
        </label>
        <button type="button" className={styles.primaryButton} onClick={saveProfile}>{saved ? <><Check /> تم الحفظ</> : "حفظ"}</button>
      </section>

      <section className={styles.card} aria-labelledby="test-role-heading">
        <div className={styles.cardHeading}><span className={styles.headingIcon}><ShieldCheck /></span><h2 id="test-role-heading">الدور التجريبي (Mock فقط)</h2></div>
        <label className={styles.field} htmlFor="test-role-select">اختيار الدور للاختبار
          <select id="test-role-select" className={styles.testRoleSelect} value={testRole} onChange={(event) => changeTestRole(event.target.value as TestRole)}>
            {TEST_ROLES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <p className={styles.note}>هذا اختيار تجريبي محفوظ على هذا الجهاز فقط باستخدام localStorage، ولا يغيّر صلاحيات الحساب أو أي بيانات على الخادم.</p>
      </section>

      <section className={styles.card} aria-labelledby="appearance-heading">
        <div className={styles.cardHeading}><span className={styles.headingIcon}><Sun /></span><h2 id="appearance-heading">المظهر</h2></div>
        <div className={styles.themeOptions}>
          {([{ value: "light", label: "فاتح", Icon: Sun }, { value: "dark", label: "ليلي", Icon: Moon }, { value: "system", label: "تلقائي", Icon: Monitor }] as const).map(({ value, label, Icon }) => (
            <button type="button" key={value} className={`${styles.themeOption} ${settings.theme === value ? styles.themeSelected : ""}`} aria-pressed={settings.theme === value} onClick={() => changeTheme(value)}>
              <Icon /><span>{label}</span>{settings.theme === value && <Check className={styles.optionCheck} />}
            </button>
          ))}
        </div>
        <p className={styles.note}>التلقائي يتبع إعدادات المظهر في جهازك.</p>
      </section>

      <section className={styles.card} aria-labelledby="general-notifications-heading">
        <div className={styles.cardHeading}><span className={styles.headingIcon}><Bell /></span><h2 id="general-notifications-heading">الإشعارات العامة</h2></div>
        <Toggle label="تنبيهات خارج التطبيق" description="تفضيل محفوظ فقط، دون طلب إذن المتصفح حالياً." checked={settings.generalNotifications} onChange={(checked) => update({ generalNotifications: checked })} />
      </section>

      <section className={styles.card} aria-labelledby="favorite-notifications-heading">
        <div className={styles.cardHeading}><span className={styles.headingIcon}><Heart /></span><h2 id="favorite-notifications-heading">إشعارات الفعاليات المفضلة</h2></div>
        <Toggle label="تنبيهات الفعاليات المفضلة" description="تفضيل محفوظ فقط." checked={settings.favoriteEventNotifications} onChange={(checked) => update({ favoriteEventNotifications: checked })} />
      </section>

      <section className={styles.card} aria-labelledby="about-heading">
        <div className={styles.cardHeading}><span className={styles.headingIcon}><Info /></span><h2 id="about-heading">عن حاضر</h2></div>
        <div className={styles.aboutRow}><span>رقم النسخة</span><b dir="ltr">{APP_VERSION}</b></div>
        <a className={styles.contactButton} href={CONTACT_URL} target="_blank" rel="noopener noreferrer">تواصل معنا <ExternalLink /></a>
        <p className={styles.note}>رابط التواصل مؤقت: {CONTACT_URL}</p>
      </section>
    </main>
  );
}

function Toggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className={styles.toggleRow}>
    <div className={styles.toggleText}><strong>{label}</strong><small>{description}</small></div>
    <button type="button" role="switch" aria-checked={checked} aria-label={label} className={`${styles.switch} ${checked ? styles.switchOn : ""}`} onClick={() => onChange(!checked)}><span /></button>
  </div>;
}
