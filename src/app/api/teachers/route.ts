/**
 * GET /api/teachers
 *
 * قائمة المدرسين المعتمدين — إحصائيات محسوبة فعلياً من قاعدة البيانات:
 * - عدد الطلاب: مجموع الطلاب المسجلين في كورسات المدرس
 * - عدد الكورسات: الكورسات المنشورة
 * - التقييم: متوسط تقييمات الكورسات المقيمّة فقط
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "12", 10) || 12, 50);
    const q = searchParams.get("q");
    const params: unknown[] = [];
    let where = `t.approved = TRUE AND u.status = 'ACTIVE'`;
    if (q && q.trim()) {
      params.push(`%${q.trim()}%`);
      const p = `$${params.length}`;
      where += ` AND (u.name ILIKE ${p} OR t.specialization ILIKE ${p} OR t.bio ILIKE ${p})`;
    }
    params.push(limit);
    const limitIdx = params.length;

    const rows = await queryMany(
      `SELECT t.id, t.title, t.bio, t.specialization, t.years_experience, t.education,
              t.rating, t.approved, t.verified,
              COALESCE((SELECT COUNT(*) FROM courses c WHERE c.teacher_id = t.id AND c.is_published = TRUE), 0) AS total_courses,
              COALESCE((SELECT COALESCE(SUM(c.student_count), 0) FROM courses c WHERE c.teacher_id = t.id AND c.is_published = TRUE), 0) AS total_students,
              u.name, u.avatar_url
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       WHERE ${where}
       ORDER BY total_students DESC, u.name ASC
       LIMIT $${limitIdx}`,
      params,
    );

    const teachers = rows.map((t) => ({
      id: t.id,
      name: t.name,
      title: t.title ?? "مدرس",
      bio: t.bio ?? "",
      specialization: t.specialization ?? "",
      yearsExperience: t.years_experience ?? 0,
      education: t.education ?? "",
      rating: Number(t.rating) || 0,
      totalStudents: Number(t.total_students) || 0,
      totalCourses: Number(t.total_courses) || 0,
      avatarUrl: t.avatar_url ?? undefined,
    }));

    return NextResponse.json({ teachers });
  } catch (err) {
    console.error("Teachers error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
