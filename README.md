# حاضر — Haddir

منصة اكتشاف الفعاليات وحجز التذاكر في السودان. الواجهة عربية RTL، والتوقيت
بتوقيت الخرطوم، والتصميم مبني للجوال أولاً.

الموقع: [haddir.net](https://haddir.net)

## ما هو المشروع

تطبيق Next.js واحد فيه الموقع العام ولوحات الإدارة وواجهات برمجية داخلية:

- **الموقع العام**: الرئيسية، صفحة الفعالية، حجز التذكرة مع رفع إيصال التحويل
  البنكي، تذاكري، المفضلة، الإشعارات، الإعدادات.
- **مراجعة الحجوزات**: اعتماد أو رفض الحجز بعد مراجعة الإيصال، وإصدار التذكرة
  وإرسالها بالبريد.
- **الإدارة**: الفعاليات وفئات التذاكر وطرق الدفع، المالية، المستخدمون والأدوار،
  إسناد الفعاليات إلى المنظّمين والمشرفين، الإشعارات الجماعية.
- **البوابة**: مسح تذكرة بالكاميرا أو إدخال كود الدخول يدوياً.
- **لوحة المعلن**: أرقام الفعاليات المسندة إليه.

## التقنيات

Next.js 15 (App Router) وTypeScript، Supabase (Postgres والتخزين)، الدخول بحساب
قوقل عبر NextAuth، إشعارات المتصفح عبر web-push، والنشر على Vercel.

## التشغيل

```bash
npm install
npm run dev
```

### متغيرات البيئة

لا تُحفظ القيم في المستودع. هذه الأسماء فقط، وتوضع في `.env.local` للتطوير وفي
إعدادات المشروع على Vercel للنشر:

| المتغير | إلزامي | الغرض |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | نعم | عنوان مشروع Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | نعم | المفتاح العام، يظهر في المتصفح |
| `SUPABASE_SERVICE_ROLE_KEY` | نعم | مفتاح الخادم، لا يظهر في المتصفح أبداً |
| `AUTH_SECRET` | نعم | تشفير الجلسة |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | نعم | الدخول بحساب قوقل |
| `SUPABASE_JWT_SECRET` | للإشعارات اللحظية | توقيع رمز الاتصال المباشر بقاعدة البيانات |
| `VAPID_PRIVATE_KEY` | لإشعارات التلفون | مفتاح إرسال إشعارات المتصفح |
| `RESEND_API_KEY` | لبريد التأكيد | إرسال تذكرة الحجز بالبريد |
| `NEXT_PUBLIC_SITE_URL`, `RESEND_FROM`, `VAPID_SUBJECT`, `TICKET_LINK_SECRET` | لا | لها قيم افتراضية في الكود |

بدون مفتاح الإشعارات أو البريد يعمل الموقع، وتُتخطى الإرسالات بصمت.

### قاعدة البيانات

الملفات في `supabase/migrations/` وتُنفَّذ يدوياً في محرر SQL في Supabase بترتيب
اسم الملف. القواعد والفحصان في `supabase/README.md`، وأهمها:

```bash
npm run check:rls
```

يفحص أن كل جدول جديد يأتي مع تشغيل RLS وسياساته في نفس ملف الترحيل.

## أوامر أخرى

```bash
npm run check:all  # كل الفحوصات مع بعض: test + rls + long-press + realtime
npm run build      # بناء للإنتاج؛ يشغّل check:all قبله، فأي فحص أحمر يوقف النشر
npm run lint       # ESLint
```

`npm run build` runs `check:all` first, so a failing check stops the deploy on Vercel instead of shipping.

## Tests

`npm test` runs the unit tests on Node's own runner: pricing, roles, receipts, the ticket QR and gate code, and a smoke check of a served page when `SMOKE_URL` is set.

`npm run e2e` runs the browser tests. It builds the app against a local stub of the database (`tests/support/supabase-stub.mjs`), starts it, mints a throwaway session, and drives the screens with Playwright. Nothing in it touches Supabase or the live site.

To point the same specs at a real database instead, set `E2E_BASE_URL`, `E2E_FREE_EVENT_ID`, `E2E_FREE_TIER_ID`, `E2E_PAID_EVENT_ID`, `E2E_PAID_TIER_ID` and `E2E_STORAGE_STATE`, then run `npx playwright test`. The two booking specs skip themselves when those are missing.
