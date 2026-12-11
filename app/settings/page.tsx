"use client";

import { useEffect, useState } from "react";
import { Check, Moon, Sun, Monitor, Heart, UserRound, Info, ExternalLink } from "lucide-react";
import { fetchProfile, saveProfile } from "@/lib/profile-api";
import { applyThemeMode, CONTACT_URL, defaultSettings, getSettings, saveSettings, type HaddirSettings, type ThemeMode } from "@/lib/settings";
import PushSettings from "@/components/PushSettings";
import styles from "./settings.module.css";

const APP_VERSION = "0.1.0";

export default function SettingsPage() {
  const [settings, setSettings] = useState<HaddirSettings>(defaultSettings);
  const [profile, setProfile] = useState({ name: "", phone: "" });
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const cached = getSettings();
    setSettings(cached);
    applyThemeMode(cached.theme);
    // The local copy fills the fields while the request is in flight.
    setProfile({ name: cached.name, phone: cached.phone });

    // The profile lives in the database now. A name or number typed before this
    // screen had a server is pushed up once, when the database has nothing yet.
    let live = true;
    void fetchProfile().then((remote) => {
      if (!live || !remote) return;
      if (!remote.name && !remote.phone && (cached.name || cached.phone)) {
        void saveProfile({ name: cached.name, phone: cached.phone })
          .then((pushed) => { if (live) setProfile(pushed); })
          .catch(() => undefined);
        return;
      }
      setProfile(remote);
    });
    return () => { live = false; };
  }, []);

  const update = (patch: Partial<HaddirSettings>) => {
    const next = saveSettings(patch);
    setSettings(next);
    setSaved(false);
  };

  const changeTheme = (theme: ThemeMode) => {
    update({ theme });
    applyThemeMode(theme);
    window.dispatchEvent(new CustomEvent("haddir:theme-mode", { detail: theme }));
  };

  const saveProfileDetails = async () => {
    if (profile.phone && !/^\d{9}$/.test(profile.phone)) {
      setPhoneError("أدخل 9 أرقام بعد +249.");
      return;
    }
    setPhoneError("");
    setSaveError("");
    setSaving(true);
    try {
      const next = await saveProfile({ name: profile.name.trim(), phone: profile.phone });
      setProfile(next);
      // The database is the record; the local copy is only the cache that fills
      // the fields on the next visit.
      saveSettings({ name: next.name, phone: next.phone });
      setSaved(true);
    } catch (error) {
      setSaveError(error instanceof Error && error.message ? error.message : "تعذر حفظ الملف الشخصي");
    } finally {
      setSaving(false);
    }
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
          <input value={profile.name} onChange={(e) => { setProfile({ ...profile, name: e.target.value }); setSaved(false); }} placeholder="اكتب اسمك" maxLength={70} />
        </label>
        <label className={styles.field}>رقم الهاتف
          <span className={styles.phoneInput} dir="ltr"><span>+249</span><input inputMode="numeric" autoComplete="tel-national" value={profile.phone} onChange={(e) => { const value = e.target.value.replace(/\D/g, "").slice(0, 9); setProfile({ ...profile, phone: value }); setPhoneError(""); setSaved(false); }} placeholder="123456789" maxLength={9} /></span>
          {phoneError && <small className={styles.error}>{phoneError}</small>}
        </label>
        {saveError && <small className={styles.error}>{saveError}</small>}
        <button type="button" className={styles.primaryButton} onClick={() => { void saveProfileDetails(); }} disabled={saving}>
          {saved && !saving ? <><Check /> تم الحفظ</> : saving ? "جارٍ الحفظ…" : "حفظ"}
        </button>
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

      <PushSettings />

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
