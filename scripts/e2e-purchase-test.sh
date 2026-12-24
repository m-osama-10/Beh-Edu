#!/bin/bash
# اختبار شامل فعلي لسلسلة الشراء: مدرس يفعل كورس → طالب يشتري → أدمن يؤكد → الطالب مسجل
set -e
BASE="http://localhost:3000"
T=/tmp/e2e-cookies
mkdir -p $T

echo "=== 1) دخول المدرس ==="
curl -s -c $T/teacher.txt -X POST $BASE/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"teacher@bakaloriaa-bey.test","password":"demo123"}' | head -c 200; echo

echo "=== 2) إنشاء كورس مدفوع (150 ج.م) ==="
SUBJECT_ID=$(curl -s -b $T/teacher.txt $BASE/api/catalog | python3 -c "import json,sys; print(json.load(sys.stdin)['subjects'][0]['id'])")
COURSE=$(curl -s -b $T/teacher.txt -X POST $BASE/api/courses/create -H "Content-Type: application/json" \
  -d "{\"title\":\"كورس اختبار الشراء الفعلي\",\"description\":\"كورس لاختبار سلسلة الدفع كاملة\",\"subjectId\":\"$SUBJECT_ID\",\"price\":150,\"isPublished\":true}")
COURSE_ID=$(echo "$COURSE" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('course',{}).get('id') or d.get('id',''))")
echo "COURSE_ID=$COURSE_ID"
[ -z "$COURSE_ID" ] && { echo "FAIL: course creation"; echo "$COURSE"; exit 1; }

echo "=== 3) إضافة قسم + درس ==="
SECTION=$(curl -s -b $T/teacher.txt -X POST $BASE/api/courses/$COURSE_ID/sections -H "Content-Type: application/json" -d '{"title":"الوحدة الأولى"}')
SECTION_ID=$(echo "$SECTION" | python3 -c "import json,sys; print(json.load(sys.stdin)['section']['id'])")
echo "SECTION_ID=$SECTION_ID"
LESSON=$(curl -s -b $T/teacher.txt -X POST $BASE/api/courses/$COURSE_ID/sections/$SECTION_ID/lessons -H "Content-Type: application/json" -d '{"title":"الدرس الأول: المقدمة","description":"شرح أساسيات"}')
LESSON_ID=$(echo "$LESSON" | python3 -c "import json,sys; print(json.load(sys.stdin)['lesson']['id'])")
echo "LESSON_ID=$LESSON_ID"

echo "=== 4) دخول الطالب ==="
curl -s -c $T/student.txt -X POST $BASE/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"student@bakaloriaa-bey.test","password":"demo123"}' | head -c 120; echo

echo "=== 5) الطالب: محاولة تسجيل مباشر في كورس مدفوع (يجب أن ترفض 402) ==="
ENROLL_CODE=$(curl -s -o /tmp/enroll-res.json -w "%{http_code}" -b $T/student.txt -X POST $BASE/api/courses/$COURSE_ID/enroll)
echo "HTTP=$ENROLL_CODE (متوقع 402)"; cat /tmp/enroll-res.json | head -c 200; echo

echo "=== 6) الطالب: إضافة للسلة ==="
curl -s -b $T/student.txt -X POST $BASE/api/cart -H "Content-Type: application/json" -d "{\"courseId\":\"$COURSE_ID\"}"; echo

echo "=== 7) الطالب: عرض السلة (السعر والإجمالي) ==="
CART=$(curl -s -b $T/student.txt $BASE/api/cart)
echo "$CART" | python3 -c "import json,sys; d=json.load(sys.stdin); print('items:', len(d['items']), '| total:', d['total'])"

echo "=== 8) الطالب: إتمام الشراء (فودافون كاش + رقم عملية) ==="
curl -s -b $T/student.txt -X POST $BASE/api/checkout -H "Content-Type: application/json" \
  -d '{"method":"VODAFONE_CASH","reference":"TEST-93452108","note":"رقم تجريبي"}'; echo

echo "=== 9) السلة بعد الشراء (يجب أن تكون فارغة) ==="
curl -s -b $T/student.txt $BASE/api/cart | python3 -c "import json,sys; d=json.load(sys.stdin); print('items:', len(d['items']))"

echo "=== 10) الطالب: طلباته (يجب أن تكون PENDING) ==="
curl -s -b $T/student.txt $BASE/api/payments | python3 -c "
import json,sys
d=json.load(sys.stdin)
for p in d['payments']: print(p['status'], p['amount'], p['reference'], p['courseTitle'])
"
echo "=== 11) الطالب: لا يزال غير مسجل (قبل التأكيد) ==="
curl -s -b $T/student.txt $BASE/api/courses/$COURSE_ID/enroll | python3 -c "import json,sys; print('enrolled:', json.load(sys.stdin).get('enrolled'))"

echo "=== 12) دخول الأدمن ==="
curl -s -c $T/admin.txt -X POST $BASE/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"admin@bakaloriaa-bey.test","password":"demo123"}' | head -c 120; echo

echo "=== 13) الأدمن: قائمة المدفوعات ==="
PAYMENTS=$(curl -s -b $T/admin.txt "$BASE/api/admin/payments?status=PENDING")
PAYMENT_ID=$(echo "$PAYMENTS" | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['payments'][0]['id'] if d['payments'] else '')")
echo "$PAYMENTS" | python3 -c "import json,sys; d=json.load(sys.stdin); print('pending:', d['summary']['pendingCount'])"

echo "=== 14) الأدمن: تأكيد الدفع وتفعيل الاشتراك ==="
curl -s -b $T/admin.txt -X PATCH $BASE/api/admin/payments -H "Content-Type: application/json" \
  -d "{\"paymentId\":\"$PAYMENT_ID\",\"action\":\"confirm\"}"; echo

echo "=== 15) الطالب: الآن مسجل فعلاً ==="
curl -s -b $T/student.txt $BASE/api/courses/$COURSE_ID/enroll | python3 -c "import json,sys; print('enrolled:', json.load(sys.stdin).get('enrolled'))"

echo "=== 16) إشعار الطالب (تم تأكيد الدفع) ==="
curl -s -b $T/student.txt $BASE/api/notifications | python3 -c "
import json,sys
d=json.load(sys.stdin)
for n in d.get('notifications', [])[:3]: print('-', n['title'])
"

echo "=== 17) إحصائيات الأدمن (إيراد فعلي 150) ==="
curl -s -b $T/admin.txt $BASE/api/admin/stats | python3 -c "
import json,sys
d=json.load(sys.stdin)
print('revenue:', d['overview']['revenue'], '| payments:', d['overview']['paymentsCount'])
"

echo "=== 18) إعلان المدرس (إشعار فعلي) ==="
curl -s -b $T/teacher.txt -X POST $BASE/api/announcements -H "Content-Type: application/json" \
  -d "{\"courseId\":\"$COURSE_ID\",\"title\":\"مراجعة نهائية\",\"content\":\"بث مباشر يوم الجمعة الساعة 8 مساءً\"}" | python3 -c "
import json,sys
d=json.load(sys.stdin)
print('published:', d.get('success'), '| notified students:', d.get('notifiedStudents'))
"

echo "=== انتهى الاختبار بنجاح ==="
