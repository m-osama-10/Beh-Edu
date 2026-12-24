# دليل النشر — بكالوريا بيه

المنصة جاهزة للنشر على Vercel مع قاعدة Neon PostgreSQL.

## 1) قاعدة البيانات (Neon)

1. أنشئ مشروعاً على [neon.tech](https://neon.tech) (الخطة المجانية تكفي للبداية).
2. انسخ **Connection string** (pooled) من لوحة المشروع.
3. طبّق المخطط وبذر الحسابات محلياً بالاتصال بنفس القاعدة:

```bash
DATABASE_URL="postgresql://...neon..." node scripts/apply-schema.mjs
DATABASE_URL="postgresql://...neon..." node scripts/seed-users.mjs
```

سيتم إنشاء 24 جدولاً + المواد والصفوف + حسابات الدخول (أدمن/مدرس/طالب).

## 2) النشر على Vercel

1. اربط مستودع GitHub بمشروع جديد على [vercel.com](https://vercel.com).
2. أضف متغيرات البيئة (Production + Preview):

| المتغير | القيمة |
| --- | --- |
| `DATABASE_URL` | رابط Neon pooled مع `?sslmode=require` |
| `NEXTAUTH_SECRET` | `openssl rand -hex 32` |
| `NEXTAUTH_URL` | رابط الموقع على Vercel |
| `NEXT_PUBLIC_APP_URL` | نفس الرابط |
| `NEXT_PUBLIC_APP_NAME` | `بكالوريا بيه` |
| `R2_ACCOUNT_ID` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | من Cloudflare R2 (مطلوبة للرفع في الإنتاج) |

3. Deploy — ثم تحقق: افتح `/api/stats` ويجب أن يرجع JSON بالأرقام الفعلية.

## 3) التخزين في الإنتاج

نظام ملفات Vercel مؤقت، لذلك رفع الفيديوهات والملفات يتطلب Cloudflare R2.
عند ضبط متغيرات R2 يتحول التطبيق تلقائياً إلى وضع روابط موقّعة (presigned).

## 4) استكشاف الأخطاء

- **500 في `/api/catalog`**: راجع `DATABASE_URL` — يجب أن يكون رابط Neon الصحيح.
- **فشل رفع الفيديو**: راجع مفاتيح R2 ووجود الباكيت.
- **فشل تسجيل الدخول**: تأكد من تنفيذ `scripts/seed-users.mjs` على القاعدة.
