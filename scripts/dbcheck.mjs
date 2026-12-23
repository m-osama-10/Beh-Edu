import pg from "pg";
import dns from "dns";
dns.setDefaultResultOrder("ipv4first");
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ||
    "postgresql://postgres.towfnhenuhjflkkgbagi:[YOUR-PASSWORD]@aws-0-us-east-1.pooler.supabase.com:6543/postgres",
  ssl: { rejectUnauthorized: false },
  dnsLookup: (h, o, cb) => dns.lookup(h, { ...o, family: 4 }, cb),
});
await client.connect();
const users = await client.query("SELECT id, email, role, name FROM users LIMIT 10");
console.log("USERS:", JSON.stringify(users.rows, null, 1));
const subs = await client.query("SELECT id, name, icon, color FROM subjects LIMIT 10");
console.log("SUBJECTS:", JSON.stringify(subs.rows.map(r => r.name)));
const grades = await client.query("SELECT id, name FROM grades");
console.log("GRADES:", JSON.stringify(grades.rows.map(r => r.name)));
const courses = await client.query("SELECT id, title, is_published, teacher_id FROM courses");
console.log("COURSES:", JSON.stringify(courses.rows));
const teachers = await client.query("SELECT id, user_id, title FROM teachers");
console.log("TEACHERS:", JSON.stringify(teachers.rows));
const students = await client.query("SELECT id, user_id FROM students");
console.log("STUDENTS:", JSON.stringify(students.rows));
await client.end();
