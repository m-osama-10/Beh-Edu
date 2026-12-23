/**
 * GET /api/courses/list
 *
 * Public: list published courses with filters.
 * Query params: subjectId, gradeId, level, q (search), sort, limit, offset
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const subjectId = searchParams.get("subjectId");
    const gradeId = searchParams.get("gradeId");
    const level = searchParams.get("level");
    const q = searchParams.get("q");
    const sort = searchParams.get("sort") ?? "newest";
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10) || 50, 100);
    const offset = Math.max(parseInt(searchParams.get("offset") ?? "0", 10) || 0, 0);

    const conditions: string[] = ["c.is_published = TRUE"];
    const values: unknown[] = [];
    const add = (clause: string, value: unknown) => {
      values.push(value);
      // Reuse the same parameter index for every ? in the clause
      conditions.push(clause.replace(/\?/g, `$${values.length}`));
    };

    if (subjectId) add("c.subject_id = ?", subjectId);
    if (gradeId) add("c.grade_id = ?", gradeId);
    if (level) add("c.level = ?", level);
    if (q) add("(c.title ILIKE ? OR c.description ILIKE ?)", `%${q}%`);

    const orderBy =
      sort === "rating"
        ? "c.rating DESC"
        : sort === "price-low"
          ? "c.price ASC"
          : sort === "popular"
            ? "c.student_count DESC"
            : "c.created_at DESC";

    values.push(limit, offset);
    const limitIdx = values.length - 1;
    const offsetIdx = values.length;

    const rows = await queryMany(
      `SELECT c.*,
              json_build_object('id', sub.id, 'name', sub.name, 'name_en', sub.name_en, 'icon', sub.icon, 'color', sub.color) AS subject,
              json_build_object('id', gr.id, 'name', gr.name, 'name_en', gr.name_en, 'level', gr.level) AS grade,
              CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
                'id', t.id, 'title', t.title, 'bio', t.bio, 'specialization', t.specialization,
                'rating', t.rating, 'total_students', t.total_students,
                'name', u.name, 'avatarUrl', u.avatar_url
              ) END AS teacher
       FROM courses c
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN grades gr ON gr.id = c.grade_id
       LEFT JOIN teachers t ON t.id = c.teacher_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY ${orderBy}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      values,
    );

    return NextResponse.json({ courses: rows });
  } catch (err) {
    console.error("List courses error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
