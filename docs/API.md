# API Reference — بكالوريا بيه

كل المسارات تحت `/api`. المصادقة عبر كوكي الجلسة `bb_session` (HttpOnly) — لا يوجد
Bearer token؛ المتصفح يرسل الكوكي تلقائياً مع كل طلب (`credentials: include`).

## المصادقة

| المسار | الوصف |
| --- | --- |
| `POST /api/auth/register` | تسجيل حساب جديد (طالب/مدرس) |
| `POST /api/auth/login` | تسجيل الدخول |
| `POST /api/auth/logout` | الخروج |
| `GET /api/auth/session` | الجلسة الحالية |
| `PATCH /api/auth/profile` | تحديث الاسم والهاتف |
| `POST /api/auth/change-password` | تغيير كلمة المرور (تتحقق من الحالية) |

## البيانات العامة

| المسار | الوصف |
| --- | --- |
| `GET /api/stats` | إحصائيات المنصة الفعلية (طلاب/كورسات/مدرسين/تقييمات) |
| `GET /api/catalog` | المواد والصفوف مع عدد الكورسات المنشورة |
| `GET /api/teachers` | المدرسون المعتمدون بإحصائياتهم المحسوبة |
| `GET /api/courses/list` | الكورسات المنشورة مع فلاتر وترتيب |
| `GET /api/courses/:id` | تفاصيل كورس كاملة (أقسام/دروس/اختبارات) |
| `GET /api/reviews/latest` | أحدث التقييمات الفعلية |

## الطالب

| المسار | الوصف |
| --- | --- |
| `GET/POST/DELETE /api/favorites` | المفضلة (متزامنة مع قاعدة البيانات) |
| `GET/POST /api/courses/:id/enroll` | التسجيل في كورس |
| `GET/POST /api/courses/:id/reviews` | تقييم الكورس — للمسجلين فقط، والمتوسط يُعاد حسابه بمشغل قاعدة البيانات |
| `GET /api/student/courses` | كورسات الطالب المسجل فيها |
| `GET /api/certificates` | شهادات الطالب |
| `GET /api/notifications` | الإشعارات + `POST /api/notifications/read` للتعليم كمقروء |

## المدرس

| المسار | الوصف |
| --- | --- |
| `GET /api/teacher/courses` | كورسات المدرس |
| `GET /api/teacher/stats` | إحصائيات فعلية: طلاب/تقييم/إيرادات شهرية/أحدث الطلاب |
| `POST /api/courses/create` + `PATCH/DELETE /api/courses/:id` | إدارة الكورسات |
| `POST /api/courses/:id/sections` + `PATCH/DELETE /api/sections/:id` | إدارة الأقسام |
| `POST /api/courses/:id/sections/:sid/lessons` + `PATCH/DELETE /api/lessons/:id` | إدارة الدروس |
| `POST /api/upload/video` / `pdf` / `cover` | روابط رفع موقّعة (R2) أو محلية |
| `POST /api/lessons/:id/video` / `attachments` / `quiz` | ربط المحتوى بالدرس |
| `POST /api/video/process` | بدء معالجة الفيديو |
| `GET /api/video/stream/:lessonId` | رابط تشغيل محمي (يتحقق من التسجيل) |

## الإدارة (ADMIN فقط)

| المسار | الوصف |
| --- | --- |
| `GET /api/admin/stats` | لوحة الأدمن كاملة بأرقام فعلية |
| `PATCH /api/admin/users` | تغيير حالة مستخدم أو اعتماد مدرس |
| `PATCH /api/admin/courses` | نشر/إخفاء/تمييز كورس |

## أكواد الأخطاء

`400` طلب غير صحيح، `401` غير مسجل، `403` ممنوع، `404` غير موجود، `500` خطأ خادم.
رسائل الأخطاء بالعربية وجاهزة للعرض مباشرة في الواجهة.
