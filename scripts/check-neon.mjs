// فحص الاتصال بقاعدة NEON
import pg from 'pg';

const NEON = 'postgresql://neondb_owner:npg_yBKlauhrq3S6@ep-lucky-lake-bnr867iz-pooler.c-10.us-east-2.aws.neon.tech/neondb?sslmode=require';

console.log('=== اختبار الاتصال بـ NEON (pooler) ===');
try {
  const client = new pg.Client({ connectionString: NEON, connectionTimeoutMillis: 15000 });
  await client.connect();
  const res = await client.query('SELECT version() as v, current_database() as db, current_user as usr');
  console.log('OK:', res.rows[0].v.slice(0, 60));
  console.log('db:', res.rows[0].db, '| user:', res.rows[0].usr);
  const tables = await client.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name`);
  console.log('جداول موجودة:', tables.rows.map(r => r.table_name).join(', ') || '(لا شيء — قاعدة فارغة)');
  await client.end();
  console.log('=== الاتصال ناجح ===');
  process.exit(0);
} catch (e) {
  console.error('FAIL:', e.message);
  process.exit(1);
}
