"use client";

import { useEffect, useState } from "react";
import { BellRing, Check } from "lucide-react";

import { enablePush, readPushState, type PushState } from "@/lib/push-client";
import styles from "@/app/settings/settings.module.css";

/**
 * The phone-notifications control in the customer settings screen. This is the
 * place a person comes back to after saying no once: it shows what the browser
 * actually thinks, and asks again only from a tap.
 */
export default function PushSettings() {
  const [state, setState] = useState<PushState>("checking");

  useEffect(() => {
    let live = true;
    void readPushState().then((next) => { if (live) setState(next); }).catch(() => { if (live) setState("unsupported"); });
    return () => { live = false; };
  }, []);

  const enable = async () => {
    setState("working");
    setState(await enablePush());
  };

  return (
    <section className={styles.card} aria-labelledby="phone-notifications-heading">
      <div className={styles.cardHeading}><span className={styles.headingIcon}><BellRing /></span><h2 id="phone-notifications-heading">إشعارات التلفون</h2></div>

      {state === "subscribed" ? <>
        <div className={styles.toggleRow}>
          <div className={styles.toggleText}><strong>مفعّلة على هذا الجهاز</strong><small>توصلك تنبيهات الحجز المعتمد وإشعارات الإدارة على تلفونك.</small></div>
          <Check aria-hidden="true" style={{ width: 20, height: 20, color: "var(--notification-success)" }} />
        </div>
        <p className={styles.note}>تقدر توقفها من إعدادات التلفون ← الإشعارات ← حاضر.</p>
      </> : null}

      {state === "ready" || state === "working" ? <>
        <div className={styles.toggleRow}>
          <div className={styles.toggleText}><strong>مو مفعّلة على هذا الجهاز</strong><small>فعّلها ويوصلك تنبيه حتى لو التطبيق مسكّر.</small></div>
        </div>
        <button type="button" className={styles.primaryButton} style={{ marginTop: 14 }} onClick={() => { void enable(); }} disabled={state === "working"}>
          <BellRing />{state === "working" ? "جارٍ التفعيل…" : "فعّل إشعارات التلفون"}
        </button>
      </> : null}

      {state === "denied" ? <>
        <div className={styles.toggleRow}>
          <div className={styles.toggleText}><strong>موقوفة من المتصفح</strong><small>هذا الموقع ممنوع من إرسال إشعارات على هذا الجهاز.</small></div>
        </div>
        <p className={styles.note}>للفتح: إعدادات المتصفح ← إعدادات الموقع ← الإشعارات ← السماح، وبعدها ارجع لهنا.</p>
      </> : null}

      {state === "ios-install" ? <>
        <div className={styles.toggleRow}>
          <div className={styles.toggleText}><strong>تحتاج تضيف حاضر للشاشة الرئيسية</strong><small>على الآيفون الإشعارات تشتغل بس من داخل التطبيق المضاف، مش من تاب سفاري.</small></div>
        </div>
        <p className={styles.note}>من سفاري: زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح حاضر من الأيقونة وارجع لهنا.</p>
      </> : null}

      {state === "unsupported" ? <>
        <div className={styles.toggleRow}>
          <div className={styles.toggleText}><strong>ما مدعومة على هذا المتصفح</strong><small>المتصفح أو الجهاز ده ما بيقدر يستقبل إشعارات من الموقع.</small></div>
        </div>
        <p className={styles.note}>الإشعارات داخل التطبيق (الجرس) بتشتغل عادي.</p>
      </> : null}

      {state === "error" ? <>
        <div className={styles.toggleRow}>
          <div className={styles.toggleText}><strong>ما قدرنا نفعّلها</strong><small>صار خطأ وقت التفعيل.</small></div>
        </div>
        <button type="button" className={styles.primaryButton} style={{ marginTop: 14 }} onClick={() => { void enable(); }}>
          <BellRing />حاول تاني
        </button>
      </> : null}

      {state === "checking" ? <p className={styles.note} style={{ margin: 0 }}>جارٍ التحقق من هذا الجهاز…</p> : null}
    </section>
  );
}
