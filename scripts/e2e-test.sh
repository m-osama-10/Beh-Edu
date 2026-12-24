#!/bin/bash
# Full end-to-end test of the platform (local storage mode)
BASE="http://localhost:3000"
JAR_T="/tmp/jar-teacher.txt"
JAR_S="/tmp/jar-student.txt"
rm -f $JAR_T $JAR_S

echo "=== 1. Teacher login ==="
curl -s -c $JAR_T -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"teacher@bakaloriaa-bey.test","password":"demo123"}' | head -c 200; echo

echo "=== 2. Student login ==="
curl -s -c $JAR_S -X POST $BASE/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"student@bakaloriaa-bey.test","password":"demo123"}' | head -c 200; echo

echo "=== 3. Catalog ==="
curl -s $BASE/api/catalog | head -c 150; echo

echo "=== 4. Public courses list ==="
curl -s "$BASE/api/courses/list?limit=5" | head -c 250; echo

COURSE_ID=$(curl -s "$BASE/api/courses/list?limit=1" | python3 -c "import sys,json; print(json.load(sys.stdin)['courses'][0]['id'])")
echo "COURSE_ID=$COURSE_ID"

echo "=== 5. Teacher creates course ==="
SUBJECT_ID=$(curl -s $BASE/api/catalog | python3 -c "import sys,json; print(json.load(sys.stdin)['subjects'][0]['id'])")
NEW=$(curl -s -b $JAR_T -X POST $BASE/api/courses/create -H 'Content-Type: application/json' \
  -d "{\"title\":\"كورس اختبار آلي\",\"description\":\"وصف\",\"subjectId\":\"$SUBJECT_ID\",\"price\":150,\"isPublished\":true}")
NEW_COURSE=$(echo $NEW | python3 -c "import sys,json; print(json.load(sys.stdin).get('course',{}).get('id','FAIL'))" 2>/dev/null)
echo "NEW_COURSE=$NEW_COURSE"

echo "=== 6. Create section ==="
SECTION=$(curl -s -b $JAR_T -X POST $BASE/api/courses/$NEW_COURSE/sections -H 'Content-Type: application/json' \
  -d '{"title":"القسم الأول"}' | python3 -c "import sys,json; print(json.load(sys.stdin).get('section',{}).get('id','FAIL'))")
echo "SECTION=$SECTION"

echo "=== 7. Create lesson ==="
LESSON=$(curl -s -b $JAR_T -X POST $BASE/api/courses/$NEW_COURSE/sections/$SECTION/lessons -H 'Content-Type: application/json' \
  -d '{"title":"درس اختبار آلي","isPreview":true}' | python3 -c "import sys,json; print(json.load(sys.stdin).get('lesson',{}).get('id','FAIL'))")
echo "LESSON=$LESSON"

echo "=== 8. Video upload target (dual-mode) ==="
UPLOAD=$(curl -s -b $JAR_T -X POST $BASE/api/upload/video -H 'Content-Type: application/json' \
  -d "{\"filename\":\"test-lesson.mp4\",\"contentType\":\"video/mp4\",\"lessonId\":\"$LESSON\"}")
echo "$UPLOAD" | head -c 250; echo
UPLOAD_URL=$(echo $UPLOAD | python3 -c "import sys,json; print(json.load(sys.stdin)['uploadUrl'])")
R2_KEY=$(echo $UPLOAD | python3 -c "import sys,json; print(json.load(sys.stdin)['r2Key'])")
STORAGE_MODE=$(echo $UPLOAD | python3 -c "import sys,json; print(json.load(sys.stdin)['storageMode'])")
echo "STORAGE_MODE=$STORAGE_MODE"

echo "=== 9. Upload a real MP4 file ==="
ffmpeg -y -loglevel quiet -f lavfi -i "testsrc2=size=320x240:rate=12:duration=5" -f lavfi -i "sine=frequency=330:duration=5" -c:v libx264 -preset veryfast -crf 32 -pix_fmt yuv420p -c:a aac -shortest /tmp/test-video.mp4
curl -s -b $JAR_T -X PUT "$BASE$UPLOAD_URL" -H 'Content-Type: video/mp4' --data-binary @/tmp/test-video.mp4 | head -c 120; echo

echo "=== 10. Attach video to lesson ==="
curl -s -b $JAR_T -X POST $BASE/api/lessons/$LESSON/video -H 'Content-Type: application/json' \
  -d "{\"r2Key\":\"$R2_KEY\",\"originalUrl\":\"$R2_KEY\",\"size\":100000}" | head -c 150; echo

echo "=== 11. Enroll student in NEW course ==="
curl -s -b $JAR_S -X POST $BASE/api/courses/$NEW_COURSE/enroll | head -c 120; echo

echo "=== 12. Student gets stream URL ==="
STREAM=$(curl -s -b $JAR_S $BASE/api/video/stream/$LESSON)
echo "$STREAM" | head -c 200; echo
STREAM_URL=$(echo $STREAM | python3 -c "import sys,json; print(json.load(sys.stdin).get('url','FAIL'))")
STREAM_TYPE=$(echo $STREAM | python3 -c "import sys,json; print(json.load(sys.stdin).get('type','FAIL'))")
echo "STREAM_TYPE=$STREAM_TYPE URL=$STREAM_URL"

echo "=== 13. Play video with Range header (seek support) ==="
curl -s -b $JAR_S -o /dev/null -w "status=%{http_code} size=%{size_download} code=%{http_code}\n" -H "Range: bytes=0-1023" "$BASE$STREAM_URL"

echo "=== 14. Anonymous user gets 401 (protection) ==="
curl -s -o /dev/null -w "no-auth status=%{http_code}\n" "$BASE/api/video/stream/$LESSON"

echo "=== 15. PDF upload + attach ==="
echo "%PDF-1.4 test content" > /tmp/test-file.pdf
PDF_UPLOAD=$(curl -s -b $JAR_T -X POST $BASE/api/upload/pdf -H 'Content-Type: application/json' \
  -d "{\"filename\":\"worksheet.pdf\",\"lessonId\":\"$LESSON\"}")
PDF_URL=$(echo $PDF_UPLOAD | python3 -c "import sys,json; print(json.load(sys.stdin)['uploadUrl'])")
PDF_KEY=$(echo $PDF_UPLOAD | python3 -c "import sys,json; print(json.load(sys.stdin)['r2Key'])")
curl -s -b $JAR_T -X PUT "$BASE$PDF_URL" -H 'Content-Type: application/pdf' --data-binary @/tmp/test-file.pdf | head -c 80; echo
ATT=$(curl -s -b $JAR_T -X POST $BASE/api/lessons/$LESSON/attachments -H 'Content-Type: application/json' \
  -d "{\"fileName\":\"worksheet.pdf\",\"fileUrl\":\"$PDF_KEY\",\"fileType\":\"pdf\",\"fileSize\":$(stat -c%s /tmp/test-file.pdf)}")
ATT_ID=$(echo $ATT | python3 -c "import sys,json; print(json.load(sys.stdin).get('attachment',{}).get('id','FAIL'))")
echo "ATT_ID=$ATT_ID"

echo "=== 16. Attachment download URL (student) ==="
curl -s -b $JAR_S $BASE/api/attachments/$ATT_ID/download | head -c 200; echo

echo "=== 17. Quiz submit (student, demo course) ==="
DEMO_COURSE=$(curl -s "$BASE/api/courses/list?limit=20" | python3 -c "
import sys,json
d = json.load(sys.stdin)
for c in d.get('courses', []):
    if c.get('title','').startswith('الجر'):
        print(c['id']); break
")
echo "DEMO_COURSE=$DEMO_COURSE"
QUIZ_ID=$(curl -s -b $JAR_S $BASE/api/courses/$DEMO_COURSE | python3 -c "
import sys,json
d = json.load(sys.stdin)
for s in d['course']['sections']:
  for l in s['lessons']:
    for q in l['quizzes']:
      print(q['id']); break
" | head -1)
echo "QUIZ_ID=$QUIZ_ID"
# Get questions and pick answer #2 for each (correct in seed)
ANSWERS=$(curl -s -b $JAR_S $BASE/api/courses/$DEMO_COURSE | python3 -c "
import sys,json
d = json.load(sys.stdin)
out = {}
for s in d['course']['sections']:
  for l in s['lessons']:
    for q in l['quizzes']:
      for qq in q['questions']:
        # correct answers are hidden from students — pick the first option
        ans = qq['answers'][0]['id']
        out[qq['id']] = ans
print(json.dumps(out))
")
curl -s -b $JAR_S -X POST $BASE/api/quizzes/$QUIZ_ID/submit -H 'Content-Type: application/json' \
  -d "{\"answers\":$ANSWERS}" | head -c 300; echo

echo "=== 18. Student courses list ==="
curl -s -b $JAR_S $BASE/api/student/courses | python3 -c "import sys,json; d=json.load(sys.stdin); print('courses:', len(d.get('courses',[])), [c['title'] for c in d.get('courses',[])])"

echo "=== 19. Quiz answers NOT leaked to students ==="
curl -s -b $JAR_S $BASE/api/courses/$DEMO_COURSE | python3 -c "
import sys,json
d = json.load(sys.stdin)
leak = False
for s in d['course']['sections']:
  for l in s['lessons']:
    for q in l['quizzes']:
      for qq in q['questions']:
        for a in qq['answers']:
          if 'is_correct' in a or 'isCorrect' in a: leak = True
print('correct answers leaked to student:', leak)
"

echo "=== DONE ==="
