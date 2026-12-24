/**
 * GET /api/teacher/stats
 *
 * إحصائيات المدرس الفعلية من قاعدة البيانات:
 * - الطلاب: مجموع الطلاب المسجلين في كورسات المدرس
 * - التقييم: متوسط تقييمات كورساته المقيمّة
 * - الإيرادات: مجموع المدفوعات المكتملة فعلاً + توزيعها شهرياً
 * - أحدث الطلاب المسجلين
 */
import { NextResponse } from "next/server";
import { queryMany, queryOne } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "TEACHER" && user.role !== "ADMIN") {
      return NextResponse.json({ error: "ممنوع" }, { status: 403 });
    }

    const teacher = await getTeacherForUser(user.id);
    if (!teacher) {
      return NextResponse.json({
        totalStudents: 0,
        totalCourses: 0,
        averageRating: 0,
        ratingCount: 0,
        totalRevenue: 0,
        monthlyRevenue: [],
        recentStudents: [],
      });
    }

    const overview = await queryOne<{
      students: string;
      courses: string;
      avg_rating: string | null;
      rating_count: string;
      revenue: string | null;
      lessons: string;
    }>(
      `SELECT
         (SELECT COALESCE(SUM(student_count), 0) FROM courses WHERE teacher_id = $1) AS students,
         (SELECT COUNT(*) FROM courses WHERE teacher_id = $1) AS courses,
         (SELECT ROUND(AVG(rating)::numeric, 1) FROM courses WHERE teacher_id = $1 AND rating_count > 0) AS avg_rating,
         (SELECT COALESCE(SUM(rating_count), 0) FROM courses WHERE teacher_id = $1) AS rating_count,
         (SELECT COALESCE(SUM(p.amount), 0) FROM payments p
           JOIN enrollments e ON e.id = p.enrollment_id
           JOIN courses c ON c.id = e.course_id
           WHERE c.teacher_id = $1 AND p.status = 'COMPLETED') AS revenue,
         (SELECT COUNT(*) FROM lessons l
           JOIN sections s ON s.id = l.section_id
           JOIN courses c ON c.id = s.course_id
           WHERE c.teacher_id = $1) AS lessons`,
      [teacher.id],
    );

    const monthlyRevenue = await queryMany(
      `SELECT TO_CHAR(date_trunc('month', p.created_at), 'YYYY-MM') AS month,
              COALESCE(SUM(p.amount), 0) AS revenue,
              COUNT(*) AS payments
       FROM payments p
       JOIN enrollments e ON e.id = p.enrollment_id
       JOIN courses c ON c.id = e.course_id
       WHERE c.teacher_id = $1 AND p.status = 'COMPLETED'
       GROUP BY 1 ORDER BY 1`,
      [teacher.id],
    );

    const recentStudents = await queryMany(
      `SELECT u.name, u.avatar_url, c.title AS course_title, e.enrolled_at
       FROM enrollments e
       JOIN students st ON st.id = e.student_id
       JOIN users u ON u.id = st.user_id
       JOIN courses c ON c.id = e.course_id
       WHERE c.teacher_id = $1 AND e.is_active = TRUE
       ORDER BY e.enrolled_at DESC
       LIMIT 20`,
      [teacher.id],
    );

    return NextResponse.json({
      totalStudents: Number(overview?.students ?? 0),
      totalCourses: Number(overview?.courses ?? 0),
      totalLessons: Number(overview?.lessons ?? 0),
      averageRating: overview?.avg_rating ? Number(overview.avg_rating) : 0,
      ratingCount: Number(overview?.rating_count ?? 0),
      totalRevenue: Number(overview?.revenue ?? 0),
      monthlyRevenue: monthlyRevenue.map((r) => ({
        month: r.month,
        revenue: Number(r.revenue),
        payments: Number(r.payments),
      })),
      recentStudents: recentStudents.map((s) => ({
        name: s.name,
        avatarUrl: s.avatar_url,
        courseTitle: s.course_title,
        enrolledAt: s.enrolled_at,
      })),
    });
  } catch (err) {
    console.error("Teacher stats error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
