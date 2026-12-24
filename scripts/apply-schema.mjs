/**
 * تطبيق مخطط قاعدة البيانات (supabase/schema.sql) على أي PostgreSQL.
 * يقرأ DATABASE_URL من البيئة أو من ملف .env — يعمل مع Neon وأي مزود.
 * Usage: node scripts/apply-schema.mjs
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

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

const schemaPath = path.join(process.cwd(), "supabase", "schema.sql");
const sql = fs.readFileSync(schemaPath, "utf8");

const client = new pg.Client({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 30000,
});

async function main() {
  await client.connect();
  const host = new URL(DATABASE_URL).hostname;
  console.log(`✓ متصل بـ: ${host}`);

  await client.query(sql);
  console.log("✓ تم تطبيق المخطط (جداول + enums + مشغلات + مرجعيات)");

  const { rows } = await client.query(
    `SELECT
       (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public') AS tables,
       (SELECT COUNT(*) FROM subjects) AS subjects,
       (SELECT COUNT(*) FROM grades) AS grades,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM courses) AS courses`,
  );
  console.log(
    `📊 جداول: ${rows[0].tables} | مواد: ${rows[0].subjects} | صفوف: ${rows[0].grades} | مستخدمون: ${rows[0].users} | كورسات: ${rows[0].courses}`,
  );
  await client.end();
  console.log("✅ اكتمل تطبيق المخطط");
}

main().catch((e) => {
  console.error("FAIL:", e);
  process.exit(1);
});
