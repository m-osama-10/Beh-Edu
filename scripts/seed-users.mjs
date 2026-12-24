/**
 * بذر الحسابات الحقيقية للمنصة (إداري + مدرس + طالب للتجربة).
 * يقرأ DATABASE_URL من البيئة أو .env — يعمل مع Neon وأي PostgreSQL.
 * الأرقام كلها أصفار فعلية — الإحصائيات تُحسب من البيانات الحقيقية فقط.
 * Usage: node scripts/seed-users.mjs
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import bcrypt from "bcryptjs";

function loadEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

loadEnv();
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL غير موجود");
  process.exit(1);
}

// كلمة سر الحسابات — يمكن تغييرها عبر متغير البيئة SEED_PASSWORD
const ACCOUNT_PASSWORD = process.env.SEED_PASSWORD || "demo123";

const ACCOUNTS = [
  { email: "admin@bakaloriaa-bey.test", name: "مدير المنصة", role: "ADMIN" },
  { email: "teacher@bakaloriaa-bey.test", name: "أ. محمد عبد الله", role: "TEACHER" },
  { email: "student@bakaloriaa-bey.test", name: "أحمد محمود", role: "STUDENT" },
];

const client = new pg.Client({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 30000,
});

async function main() {
  await client.connect();
  const host = new URL(DATABASE_URL).hostname;
  console.log(`✓ متصل بـ: ${host}`);

  const passwordHash = bcrypt.hashSync(ACCOUNT_PASSWORD, 10);

  for (const u of ACCOUNTS) {
    const result = await client.query(
      `INSERT INTO users (email, password_hash, name, role, status, email_verified)
       VALUES ($1, $2, $3, $4, 'ACTIVE', TRUE)
       ON CONFLICT (email) DO UPDATE
         SET password_hash = $2, name = $3, role = $4, status = 'ACTIVE'
       RETURNING id, email, role`,
      [u.email, passwordHash, u.name, u.role],
    );
    const row = result.rows[0];
    console.log(`✓ ${u.role.padEnd(8)} ${u.email}`);

    if (u.role === "TEACHER") {
      // ملف مدرس حقيقي — كل الإحصائيات أصفار حتى تُحسب من بيانات فعلية
      await client.query(
        `INSERT INTO teachers (user_id, title, bio, specialization, verified, approved)
         VALUES ($1, 'مدرس', 'مدرس على منصة بكالوريا بيه.', 'الرياضيات', true, true)
         ON CONFLICT (user_id) DO NOTHING`,
        [row.id],
      );
      console.log("  ✓ ملف المدرس أُنشئ (إحصائيات فعلية = 0)");
    }

    if (u.role === "STUDENT") {
      const grade = await client.query(`SELECT id FROM grades WHERE level = 3 LIMIT 1`);
      if (grade.rows.length > 0) {
        await client.query(
          `INSERT INTO students (user_id, grade_id, target_year)
           VALUES ($1, $2, '2025/2026')
           ON CONFLICT (user_id) DO NOTHING`,
          [row.id, grade.rows[0].id],
        );
        console.log("  ✓ ملف الطالب أُنشئ (الصف الثالث الثانوي)");
      }
    }

    await client.query(
      `INSERT INTO profiles (user_id, country)
       VALUES ($1, 'مصر')
       ON CONFLICT (user_id) DO NOTHING`,
      [row.id],
    );
  }

  const { rows } = await client.query(
    `SELECT
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM courses) AS courses,
       (SELECT COUNT(*) FROM enrollments) AS enrollments,
       (SELECT COUNT(*) FROM reviews) AS reviews`,
  );
  console.log(
    `\n📊 مستخدمون: ${rows[0].users} | كورسات: ${rows[0].courses} | تسجيلات: ${rows[0].enrollments} | تقييمات: ${rows[0].reviews}`,
  );
  await client.end();
  console.log("✅ اكتمل بذر الحسابات — لا يوجد أي محتوى وهمي");
}

main().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
