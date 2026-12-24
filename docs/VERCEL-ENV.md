# متغيرات البيئة للنشر على Vercel — بكالوريا بيه

انسخ القيم كما هي في **Vercel → Project → Settings → Environment Variables**
لكل بيئات Production و Preview و Development.

> مهم: التخزين المحلي (`.data/uploads`) لا يعمل على Vercel لأن نظام الملفات
> مؤقت. لذلك يجب تفعيل Cloudflare R2 في الإنتاج حتى يعمل رفع الفيديوهات.

---

## 1) قاعدة البيانات (Supabase)

| المتغير | القيمة |
| --- | --- |
| `DATABASE_URL` | `postgresql://postgres.towfnhenuhjflkkgbagi:<كلمة-السر>@aws-0-us-east-1.pooler.supabase.com:6543/postgres` |
| `DIRECT_URL` | `postgresql://postgres.towfnhenuhjflkkgbagi:<كلمة-السر>@aws-0-us-east-1.pooler.supabase.com:5432/postgres` |

- `<كلمة-السر>` = كلمة سر قاعدة بيانات المشروع، مع ترميز URL (مثال: `@` تصبح `%40`).
- إذا نسيتها: Supabase → Project Settings → Database → **Reset database password**، ثم حدّث المتغيرين.
- للتحقق سريعاً من صحة الاتصال بعد النشر: افتح `/api/catalog` — يجب أن تُرجع JSON فيه المواد الدراسية.

### بديل: أي قاعدة PostgreSQL أخرى
يمكن استخدام أي مزود PostgreSQL (Neon / Supabase / Railway). بعد إنشاء القاعدة نفّذ:
`supabase/schema.sql` ثم `scripts/seed-users.ts` لإنشاء حسابات الدخول التجريبية.

---

## 2) التخزين (Cloudflare R2) — مطلوب في الإنتاج

| المتغير | القيمة |
| --- | --- |
| `R2_ACCOUNT_ID` | `b1b92e783ca5a2d6291ec3ce23d3090a` |
| `R2_BUCKET` | `bakaloriaa-bey` |
| `R2_ACCESS_KEY_ID` | مفتاح الوصول من Cloudflare → R2 → Manage API Tokens |
| `R2_SECRET_ACCESS_KEY` | المفتاح السري المرتبط به |
| `R2_ENDPOINT` | `https://b1b92e783ca5a2d6291ec3ce23d3090a.r2.cloudflarestorage.com` |
| `R2_PUBLIC_URL` | `https://pub-xxxx.r2.dev` (اختياري، يفعّل روابط عامة) |

عند ضبط القيم الثلاث الأولى يتحول التطبيق تلقائياً إلى وضع R2 ويستخدم
روابط موقّعة (presigned) لرفع وتشغيل الملفات.

---

## 3) الإعدادات العامة

| المتغير | القيمة |
| --- | --- |
| `NEXT_PUBLIC_APP_NAME` | `بكالوريا بيه` |
| `NEXT_PUBLIC_APP_URL` | رابط موقعك على Vercel (مثال: `https://beh-edu.vercel.app`) |
| `NEXTAUTH_SECRET` | `4566cef8ed4d1c3eb65ba6142aae42e60ad68ce70ce32fb03305ff816cf555d5` |
| `NEXTAUTH_URL` | نفس رابط الموقع |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` (اختياري — Vercel لا يوفّر ffmpeg، المعالجة تعمل على خادم خارجي) |
| `FFPROBE_PATH` | `/usr/bin/ffprobe` |
| `VIDEO_ENCRYPTION_KEY` | مفتاح تشفير HLS (32 بايت hex) — يُولّد بـ `openssl rand -hex 32` |
| `LOCAL_STORAGE_DIR` | اتركه فارغاً في الإنتاج |

> ملاحظة: متغيرات `NEXT_PUBLIC_SUPABASE_URL` و `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
> و `SUPABASE_SERVICE_ROLE_KEY` غير مطلوبة لتشغيل المنصة، لأن كل عمليات
> قاعدة البيانات تتم عبر اتصال PostgreSQL مباشر.

---

## 4) خطوات النشر

### الطريقة الأولى — استلام النشر الجاهز (الأسرع)
تم بالفعل بناء المشروع بنجاح على Vercel (Build Completed ✓).
افتح رابط الاستلام خلال مدة صلاحيته لتصبح النشر ملكاً لحسابك:
`https://vercel.com/claim-deployment?code=79dbf492-0ed4-450e-980f-d2504fb7aace`
بعد الاستلام: Settings → Environment Variables → أضف متغيرات الأقسام 1+2+3 → ثم Redeploy.

### الطريقة الثانية — ربط المستودع (دائمة وموصى بها)
1. المستودع على GitHub جاهز: `m-osama-10/Beh-Edu`.
2. في Vercel: **Add New Project** → اختر المستودع → Framework Preset: `Next.js`.
3. أضف المتغيرات أعلاه (القسم 1 + 2 + 3).
4. اضغط **Deploy** — كل commit جديد على `main` سينشر تلقائياً.

> ملاحظة: الإصلاح الأخير (maxDuration = 60) مطلوب لنجاح النشر على خطة Hobby —
> وهو مضبوط في المستودع بالفعل.

بعد النشر: سجّل الدخول بالحسابات التجريبية:

| الدور | البريد | كلمة المرور |
| --- | --- | --- |
| مدير | `admin@bakaloriaa-bey.test` | `demo123` |
| مدرس | `teacher@bakaloriaa-bey.test` | `demo123` |
| طالب | `student@bakaloriaa-bey.test` | `demo123` |

> هذه الحسابات تُنشأ عبر `scripts/seed-users.ts` بعد تطبيق `supabase/schema.sql`
> على قاعدة البيانات.

---

## 5) التشغيل المحلي (بدون أي حسابات خارجية)

```bash
bun install
bun run scripts/local-db.ts      # يشغّل PostgreSQL محلي على 127.0.0.1:5433
node scripts/seed-demo-content.mjs
bun run dev
```

ثم افتح `http://localhost:3000` وسجّل الدخول بالحسابات أعلاه.
التخزين في هذا الوضع محلي داخل `.data/uploads`، ورفع الفيديو والاختبارات يعمل بالكامل.

---

## 6) اختبار سريع بعد النشر

```bash
curl -s https://<your-domain>/api/catalog | head -c 200
curl -s -X POST https://<your-domain>/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"teacher@bakaloriaa-bey.test","password":"demo123"}'
```

النتيجة المتوقعة: JSON فيه `"redirectTo":"teacher-dashboard"`.

---

## 7) أخطاء معروفة وحلولها

| الخطأ | السبب | الحل |
| --- | --- | --- |
| `حدث خطأ غير متوقع أثناء تسجيل الدخول` | `DATABASE_URL` فارغ أو كلمة السر خاطئة | صحّح المتغير ثم أعد النشر |
| `Tenant or user not found` | مرجع المشروع أو المنطقة أو كلمة السر غير صحيحة | تأكد من `postgres.towfnhenuhjflkkgbagi` و `aws-0-us-east-1` |
| رفع الفيديو لا يعمل على Vercel | متغيرات R2 غير مكتملة | أكمل القسم 2 |
| `relation "users" does not exist` | لم يُطبَّق مخطط قاعدة البيانات | نفّذ `supabase/schema.sql` |
