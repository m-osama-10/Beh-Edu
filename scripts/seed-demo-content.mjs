/**
 * Seed demo content: course + sections + lessons + real video + PDF + quiz
 * + student enrollment. Makes the platform immediately testable.
 *
 * Run: node scripts/seed-demo-content.mjs
 */
import pg from "pg";
import dns from "dns";
import { promises as fs } from "fs";
import path from "path";
import { execSync } from "child_process";

const DB_URL = process.env.DATABASE_URL ||
  "postgresql://postgres.towfnhenuhjflkkgbagi:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:6543/postgres";

const client = new pg.Client({
  connectionString: DB_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 30000,
});

// Resolve pooler host to IPv4 like db-direct does
const url = new URL(DB_URL);
const { lookup } = await import("dns/promises");
const resolved = await lookup(url.hostname, { family: 4 });
client.host = resolved.address;
client.port = parseInt(url.port) || 5432;

await client.connect();
console.log("Connected to DB");

const q = (sql, params) => client.query(sql, params);

async function main() {
  // --- Find demo accounts ---
  const teacherUser = (await q("SELECT id, name FROM users WHERE email = $1", ["teacher@bakaloriaa-bey.test"])).rows[0];
  const studentUser = (await q("SELECT id, name FROM users WHERE email = $1", ["student@bakaloriaa-bey.test"])).rows[0];
  if (!teacherUser || !studentUser) {
    throw new Error("Demo users not found — run seed-users first");
  }
  const teacher = (await q("SELECT id FROM teachers WHERE user_id = $1", [teacherUser.id])).rows[0];
  const student = (await q("SELECT id FROM students WHERE user_id = $1", [studentUser.id])).rows[0];
  if (!teacher || !student) throw new Error("teacher/students profile rows missing");

  const subject = (await q("SELECT id FROM subjects WHERE name LIKE '%رياضيات%' OR name LIKE '%الرياضيات%' LIMIT 1")).rows[0]
    ?? (await q("SELECT id FROM subjects LIMIT 1")).rows[0];
  const grade = (await q("SELECT id FROM grades ORDER BY level DESC LIMIT 1")).rows[0];
  console.log("teacher:", teacher.id, "student:", student.id, "subject:", subject.id, "grade:", grade.id);

  // --- Create demo course if missing ---
  let course = (await q("SELECT id FROM courses WHERE title = $1", ["الرياضيات — البكالوريا (كورس تجريبي)"])).rows[0];
  if (!course) {
    course = (await q(
      `INSERT INTO courses (teacher_id, subject_id, grade_id, title, slug, description, price, level, academic_year, is_published, is_featured)
       VALUES ($1,$2,$3,$4,$5,$6,0,'BEGINNER','2025/2026',TRUE,TRUE) RETURNING id`,
      [
        teacher.id, subject.id, grade.id,
        "الرياضيات — البكالوريا (كورس تجريبي)",
        "math-bacc-demo",
        "كورس تجريبي شامل في الرياضيات للنظام الجديد (بكالوريا). يشرح الأساسيات خطوة بخطوة مع أمثلة محلولة وملفات PDF واختبارات قصيرة بعد كل درس.",
      ],
    )).rows[0];
    console.log("created course:", course.id);
  } else {
    console.log("course exists:", course.id);
  }

  // --- Section ---
  let section = (await q("SELECT id FROM sections WHERE course_id = $1 ORDER BY sort_order LIMIT 1", [course.id])).rows[0];
  if (!section) {
    section = (await q(
      "INSERT INTO sections (course_id, title, description, sort_order) VALUES ($1,$2,$3,0) RETURNING id",
      [course.id, "الوحدة الأولى: الأساسيات", "الدرس الأول والمراجعة والاختبار القصير"],
    )).rows[0];
    console.log("created section:", section.id);
  }

  // --- Lesson 1: video lesson ---
  let videoLesson = (await q("SELECT id FROM lessons WHERE section_id = $1 AND title LIKE '%مقدمة%' LIMIT 1", [section.id])).rows[0];
  if (!videoLesson) {
    videoLesson = (await q(
      "INSERT INTO lessons (section_id, title, description, sort_order, duration, is_preview, is_published) VALUES ($1,$2,$3,0,90,TRUE,TRUE) RETURNING id",
      [section.id, "مقدمة الكورس: كيف تبدأ صح", "الدرس التمهيدي — مشاهدته مجانية للجميع", 0],
    )).rows[0];
    console.log("created video lesson:", videoLesson.id);
  }

  // --- Lesson 2: PDF lesson ---
  let pdfLesson = (await q("SELECT id FROM lessons WHERE section_id = $1 AND title LIKE '%مراجعة%' LIMIT 1", [section.id])).rows[0];
  if (!pdfLesson) {
    pdfLesson = (await q(
      "INSERT INTO lessons (section_id, title, description, sort_order, duration, is_preview, is_published) VALUES ($1,$2,$3,1,30,FALSE,TRUE) RETURNING id",
      [section.id, "ملف مراجعة الوحدة الأولى (PDF)", "حمّل الملزمة وراجع أهم القواعد", 1],
    )).rows[0];
    console.log("created pdf lesson:", pdfLesson.id);
  }

  // --- Lesson 3: quiz lesson ---
  let quizLesson = (await q("SELECT id FROM lessons WHERE section_id = $1 AND title LIKE '%اختبار%' LIMIT 1", [section.id])).rows[0];
  if (!quizLesson) {
    quizLesson = (await q(
      "INSERT INTO lessons (section_id, title, description, sort_order, duration, is_preview, is_published) VALUES ($1,$2,$3,2,15,FALSE,TRUE) RETURNING id",
      [section.id, "اختبار قصير — الوحدة الأولى", "اختبر نفسك بعد ما خلصت الدروس", 2],
    )).rows[0];
    console.log("created quiz lesson:", quizLesson.id);
  }

  // --- Generate demo video file (ffmpeg testsrc + tone, 60s, 640x360) ---
  const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");
  const videoKey = `videos/original/${videoLesson.id}/demo-intro.mp4`;
  const videoPath = path.join(LOCAL_ROOT, videoKey);
  await fs.mkdir(path.dirname(videoPath), { recursive: true });
  try {
    await fs.access(videoPath);
    console.log("video file exists");
  } catch {
    console.log("generating demo video with ffmpeg...");
    execSync(
      `ffmpeg -y -f lavfi -i "testsrc2=size=640x360:rate=24:duration=60" -f lavfi -i "sine=frequency=440:duration=60" -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -c:a aac -shortest "${videoPath}"`,
      { stdio: "pipe", timeout: 120000 },
    );
    console.log("video generated:", videoPath);
  }
  const vstat = await fs.stat(videoPath);

  // --- Upsert video row ---
  const existingVideo = (await q("SELECT id FROM videos WHERE lesson_id = $1", [videoLesson.id])).rows[0];
  if (!existingVideo) {
    await q(
      `INSERT INTO videos (lesson_id, r2_key, original_url, status, duration_480p, size_480p)
       VALUES ($1,$2,$3,'UPLOADED',60,$4)`,
      [videoLesson.id, videoKey, videoKey, vstat.size],
    );
    console.log("video row inserted");
  } else {
    await q(
      `UPDATE videos SET r2_key=$1, original_url=$1, status='UPLOADED' WHERE lesson_id=$2`,
      [videoKey, videoLesson.id],
    );
    console.log("video row updated");
  }

  // --- Generate demo PDF ---
  const pdfKey = `attachments/${pdfLesson.id}/ملزمة-الوحدة-الأولى.pdf`;
  const pdfPath = path.join(LOCAL_ROOT, pdfKey);
  await fs.mkdir(path.dirname(pdfPath), { recursive: true });
  try {
    await fs.access(pdfPath);
    console.log("pdf file exists");
  } catch {
    console.log("generating demo PDF...");
    // Minimal single-page PDF with Arabic-safe simple content (test marker)
    execSync(
      `python3 - << 'PYEOF'
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import os
font_path = "/usr/share/fonts/truetype/chinese/NotoSansSC-Regular.ttf"
c = canvas.Canvas("${pdfPath}", pagesize=A4)
try:
    pdfmetrics.registerFont(TTFont("Noto", font_path))
    c.setFont("Noto", 20)
    c.drawCentredString(300, 780, "بكالوريا بيه — ملزمة الوحدة الأولى")
    c.setFont("Noto", 13)
    lines = ["مراجعة سريعة: أهم القواعد والمعادلات", "1) الجمع والطرح داخل الأقواس", "2) تحويل الكسور إلى أعداد عشرية", "3) حل المعادلة الخطية البسيطة", "", "راجع الدرس المسجل ثم جرب الاختبار القصير."]
    y = 730
    for line in lines:
        c.drawCentredString(300, y, line)
        y -= 30
except Exception as e:
    c.setFont("Helvetica", 14)
    c.drawString(100, 780, "Baccalaureate Bey - Unit 1 Review Sheet")
finally:
    c.save()
PYEOF`,
      { stdio: "pipe", timeout: 30000 },
    );
    console.log("pdf generated");
  }
  const pstat = await fs.stat(pdfPath);

  // --- Upsert PDF attachment ---
  const existingAtt = (await q("SELECT id FROM lesson_attachments WHERE lesson_id = $1", [pdfLesson.id])).rows[0];
  if (!existingAtt) {
    await q(
      `INSERT INTO lesson_attachments (lesson_id, file_name, file_url, file_type, file_size, is_downloadable)
       VALUES ($1,$2,$3,'pdf',$4,TRUE)`,
      [pdfLesson.id, "ملزمة-الوحدة-الأولى.pdf", pdfKey, pstat.size],
    );
    console.log("attachment inserted");
  } else {
    await q(`UPDATE lesson_attachments SET file_url=$1, file_size=$2 WHERE id=$3`, [pdfKey, pstat.size, existingAtt.id]);
    console.log("attachment updated");
  }

  // --- Quiz ---
  const existingQuiz = (await q("SELECT id FROM quizzes WHERE lesson_id = $1", [quizLesson.id])).rows[0];
  if (!existingQuiz) {
    const quiz = (await q(
      `INSERT INTO quizzes (lesson_id, title, description, passing_score, time_limit)
       VALUES ($1,$2,$3,60,10) RETURNING id`,
      [quizLesson.id, "اختبار الوحدة الأولى", "5 دقائق — أسئلة اختيار من متعدد", ],
    )).rows[0];
    const questions = [
      { text: "ما نتيجة 7 × 8؟", answers: ["54", "56", "48", "64"], correct: 1, expl: "7 × 8 = 56" },
      { text: "ما هو ناتج (15 - 3) ÷ 4؟", answers: ["2", "3", "4", "5"], correct: 1, expl: "15-3=12 ثم 12÷4=3" },
      { text: "العدد النسبي يمكن كتابته في صورة ...", answers: ["عدد صحيح فقط", "كسر a/b حيث b لا يساوي صفر", "جذر تربيعي", "عدد أسّي"], correct: 1, expl: "تعريف العدد النسبي" },
      { text: "إذا كان 2x + 6 = 14 فإن x =", answers: ["2", "4", "6", "8"], correct: 1, expl: "2x=8 فلا x=4" },
    ];
    for (const qn of questions) {
      const question = (await q(
        "INSERT INTO questions (quiz_id, text, type, points, explanation) VALUES ($1,$2,'SINGLE_CHOICE',1,$3) RETURNING id",
        [quiz.id, qn.text, qn.expl],
      )).rows[0];
      for (let i = 0; i < qn.answers.length; i++) {
        await q(
          "INSERT INTO answers (question_id, text, is_correct) VALUES ($1,$2,$3)",
          [question.id, qn.answers[i], i === qn.correct],
        );
      }
    }
    console.log("quiz created with 4 questions");
  } else {
    console.log("quiz exists");
  }

  // --- Enroll demo student ---
  const existingEnrollment = (await q(
    "SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2",
    [student.id, course.id],
  )).rows[0];
  if (!existingEnrollment) {
    await q(
      `INSERT INTO enrollments (student_id, course_id, user_id, price_paid, is_active)
       VALUES ($1,$2,$3,0,TRUE)`,
      [student.id, course.id, studentUser.id],
    );
    console.log("student enrolled");
  } else {
    console.log("enrollment exists");
  }

  // Update course stats
  await q(
    `UPDATE courses SET total_lessons = (SELECT COUNT(*) FROM lessons l JOIN sections s ON s.id=l.section_id WHERE s.course_id=courses.id),
     total_duration = (SELECT COALESCE(SUM(l.duration),0) FROM lessons l JOIN sections s ON s.id=l.section_id WHERE s.course_id=courses.id)
     WHERE id = $1`,
    [course.id],
  );

  console.log("\nDONE. Course id:", course.id);
  console.log("Video lesson:", videoLesson.id);
  console.log("PDF lesson:", pdfLesson.id);
  console.log("Quiz lesson:", quizLesson.id);
}

main()
  .catch((e) => { console.error("FAILED:", e.message); process.exitCode = 1; })
  .finally(async () => { await client.end(); });
