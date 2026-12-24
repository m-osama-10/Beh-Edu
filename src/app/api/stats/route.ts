/**
 * GET /api/stats
 *
 * إحصائيات المنصة الفعلية من قاعدة البيانات — بدون أي أرقام وهمية.
 * عام: يستخدمه الهبوط وصفحة "عن المنصة".
 */
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";

export async function GET() {
  try {
    const stats = await queryOne<{
      students: string;
      teachers: string;
      courses: string;
      lessons: string;
      enrollments: string;
      avg_rating: string | null;
      reviews_count: string;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM users WHERE role = 'STUDENT' AND status = 'ACTIVE') AS students,
         (SELECT COUNT(*) FROM teachers t JOIN users u ON u.id = t.user_id
           WHERE t.approved = TRUE AND u.status = 'ACTIVE') AS teachers,
         (SELECT COUNT(*) FROM courses WHERE is_published = TRUE) AS courses,
         (SELECT COUNT(*) FROM lessons l JOIN sections s ON s.id = l.section_id
           JOIN courses c ON c.id = s.course_id WHERE c.is_published = TRUE) AS lessons,
         (SELECT COUNT(*) FROM enrollments WHERE is_active = TRUE) AS enrollments,
         (SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews) AS avg_rating,
         (SELECT COUNT(*) FROM reviews) AS reviews_count`,
    );

    return NextResponse.json({
      students: Number(stats?.students ?? 0),
      teachers: Number(stats?.teachers ?? 0),
      courses: Number(stats?.courses ?? 0),
      lessons: Number(stats?.lessons ?? 0),
      enrollments: Number(stats?.enrollments ?? 0),
      averageRating: stats?.avg_rating ? Number(stats.avg_rating) : 0,
      reviewsCount: Number(stats?.reviews_count ?? 0),
    });
  } catch (err) {
    console.error("Stats error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
