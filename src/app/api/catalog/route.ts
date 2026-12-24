/**
 * GET /api/catalog
 *
 * Public catalog metadata: all subjects (with course counts) and grades.
 * Used by the courses page filters and the landing page.
 */
import { NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";

export async function GET() {
  try {
    const [subjects, grades] = await Promise.all([
      queryMany(
        `SELECT s.*, (SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id AND c.is_published = TRUE) AS course_count
         FROM subjects s
         ORDER BY s.name ASC`,
      ),
      queryMany(
        `SELECT g.*, (SELECT COUNT(*) FROM courses c WHERE c.grade_id = g.id AND c.is_published = TRUE) AS course_count
         FROM grades g
         ORDER BY g.level ASC`,
      ),
    ]);
    return NextResponse.json({ subjects, grades });
  } catch (err) {
    console.error("Catalog error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
