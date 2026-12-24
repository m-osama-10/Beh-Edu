# متغيرات النشر على Vercel — بكالوريا بيه

هذا الدليل يشرح كل متغير بيئة لازم تضبطه في Vercel قبل النشر، بالترتيب.

**كيفية الإضافة:** Vercel → المشروع → Settings → Environment Variables → أضف كل متغير لـ Production و Preview.

---

## 1) قاعدة البيانات (NEON PostgreSQL)

| المتغير | القيمة |
| --- | --- |
| `DATABASE_URL` | رابط الاتصال **Pooled** من لوحة Neon (ينتهي بـ `-pooler` و `sslmode=require`) |
| `DIRECT_URL` | نفس الرابط (يُستخدم احتياطياً) |

خطوات الحصول عليه:

1. سجل حساب مجاني على [neon.tech](https://neon.tech) → أنشئ Project.
2. من لوحة Neon: **Connection Details** → اختر **Pooled connection** → انسخ الرابط.
3. الرابط يبدو هكذا:
   ```
   postgresql://neondb_owner:********@ep-xxxx-pooler.c-x.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```

### تجهيز القاعدة مرة واحدة

```bash
# من جهازك — بعد وضع نفس DATABASE_URL في ملف .env المحلي
node scripts/apply-schema.mjs      # ينشئ كل الجداول والمشغلات
node scripts/seed-users.mjs        # يبذر حسابات الأدمن والمدرس والطالب
```

---

## 2) الجلسات والمصادقة

| المتغير | القيمة |
| --- | --- |
| `NEXTAUTH_SECRET` | مفتاح عشوائي ثابت: ولّده بـ `openssl rand -hex 32` |
| `NEXTAUTH_URL` | رابط الموقع الإنتاجي: `https://your-domain.vercel.app` |
| `NEXT_PUBLIC_APP_URL` | نفس الرابط |
| `NEXT_PUBLIC_APP_NAME` | `بكالوريا بيه` |

> مهم: بعد تغيير `NEXTAUTH_SECRET` ستُسجَّل خروج كل الجلسات الحالية.

---

## 3) التخزين — Cloudflare R2 (إلزامي في الإنتاج)

على Vercel نظام الملفات **مؤقت** — أي ملف يُرفَع على القرص يضيع. لذلك الرفع الفعلي للفيديوهات وPDF والغلاف يتطلب R2. بدونها الرفع يعمل للتطوير فقط (وضع القرص المحلي).

| المتغير | القيمة |
| --- | --- |
| `R2_ACCOUNT_ID` | من لوحة Cloudflare → R2 → الحساب |
| `R2_BUCKET` | `bakaloriaa-bey` |
| `R2_ACCESS_KEY_ID` | من R2 → Manage API Tokens → إنشاء Token بصلاحيات Object Read & Write |
| `R2_SECRET_ACCESS_KEY` | السر المقابل |
| `R2_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `R2_PUBLIC_URL` | اتركه فارغاً (الملفات تُقدَّم بروابط موقّعة مؤقتة) |

الفيديوهات تُقدَّم دائماً عبر روابط موقّعة قصيرة العمر مع علامة مائية باسم الطالب — لا حاجة لجعل الـ bucket عاماً.

---

## 4) معالجة الفيديو

| المتغير | القيمة |
| --- | --- |
| `VIDEO_ENCRYPTION_KEY` | مفتاح 32 بايت هيكسي: `openssl rand -hex 32` |
| `FFMPEG_PATH` | `/usr/bin/ffmpeg` (افتراضي — غيّره إن كان ffmpeg في مسار آخر) |
| `FFPROBE_PATH` | `/usr/bin/ffprobe` |

---

## 5) إعدادات الدفع (تُضبط من داخل المنصة — ليست متغيرات بيئة)

بعد أول دخول للأدمن:

1. لوحة الأدمن → تبويب **المدفوعات** → بطاقة **إعدادات الدفع**.
2. أدخل رقم **فودافون كاش** وعنوان **انستاباي** وأي ملاحظات.
3. اضغط **حفظ** — تظهر فوراً للطلاب في صفحة إتمام الشراء.

طلبات الشراء تصل نفس التبويب: راجع رقم العملية → **تأكيد وتفعيل** (يُنشئ الاشتراك ويُشعر الطالب) أو **رفض**.

---

## 6) خطوات النشر الكاملة

```bash
# 1) ارفع الكود إلى GitHub
git push origin main

# 2) في Vercel: Add New Project → اختر المستودع → Deploy

# 3) أضف كل متغيرات البيئة أعلاه ثم redeploy

# 4) طبّق المخطط على قاعدة Neon (مرة واحدة)

# 5) افتح الموقع → سجّل دخول الأدمن → اضبط إعدادات الدفع → أنشئ المدرسين
```

---

## أخطاء شائعة وحلولها

| الخطأ | السبب | الحل |
| --- | --- | --- |
| `حدث خطأ غير متوقع أثناء تسجيل الدخول` | `DATABASE_URL` فارغ أو خاطئ | صحّح الرابط ثم Redeploy |
| `relation "users" does not exist` | لم يُطبَّق المخطط | نفّذ `node scripts/apply-schema.mjs` |
| الرفع يفشل في الإنتاج ويحفظ محلياً | R2 غير مضبوط | املأ متغيرات R2 الخمسة |
| الفيديو لا يعمل بعد الرفع | المعالجة (HLS) لم تكتمل | انتظر — الحالة تتحول من PROCESSING إلى READY |
| رابط `Tenant or user not found` | رابط قاعدة خاطئ | استخدم رابط **Pooled** من Neon كما هو |
