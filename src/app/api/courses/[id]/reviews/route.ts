/**
 * GET  /api/courses/[id]/reviews — مراجعات الكورس الفعلية (عامة)
 * POST /api/courses/[id]/reviews — إضافة/تحديث مراجعة الطالب
 *      { rating: 1..5, comment?: string }
 *
 * التقييم يُكتب في جدول reviews، ومشغل قاعدة البيانات يعيد حساب
 * rating و rating_count للكورس وتقييم المدرس تلقائياً — أرقام فعلية 100%.
 * شروط الإضافة: طالب مسجل دخوله ومسجل فعلاً في الكورس.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, queryOne, insertOne, updateOne } from "@/lib/db-direct";
import { getSessionUser, getStudentForUser } from "@/lib/session";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: courseId } = await params;

    const rows = await queryMany(
      `SELECT r.id, r.rating, r.comment, r.created_at, u.name, u.avatar_url
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       WHERE r.course_id = $1
       ORDER BY r.created_at DESC
       LIMIT 50`,
      [courseId],
    );

    const summary = await queryOne<{ avg: string | null; count: string }>(
      `SELECT ROUND(AVG(rating)::numeric, 1) AS avg, COUNT(*) AS count
       FROM reviews WHERE course_id = $1`,
      [courseId],
    );

    return NextResponse.json({
      reviews: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment ?? undefined,
        createdAt: r.created_at,
        userName: r.name,
        userAvatar: r.avatar_url,
      })),
      average: summary?.avg ? Number(summary.avg) : 0,
      count: Number(summary?.count ?? 0),
    });
  } catch (err) {
    console.error("Reviews GET error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: courseId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "STUDENT") {
      return NextResponse.json({ error: "التقييم متاح للطلاب فقط" }, { status: 403 });
    }

    const body = await request.json();
    const rating = Number(body?.rating);
    const comment = typeof body?.comment === "string" ? body.comment.trim() : null;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "التقييم يجب أن يكون من 1 إلى 5" }, { status: 400 });
    }

    const student = await getStudentForUser(user.id);
    if (!student) return NextResponse.json({ error: "ملف الطالب غير موجود" }, { status: 404 });

    // التقييم متاح فقط للطلاب المسجلين فعلاً في الكورس
    const enrolled = await queryOne(
      `SELECT e.id FROM enrollments e
       WHERE e.student_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
      [student.id, courseId],
    );
    if (!enrolled) {
      return NextResponse.json({ error: "سجل في الكورس أولاً لتتمكن من تقييمه" }, { status: 403 });
    }

    const existing = await queryOne("SELECT id FROM reviews WHERE user_id = $1 AND course_id = $2", [
      user.id,
      courseId,
    ]);

    if (existing) {
      await updateOne("reviews", { rating, comment, updated_at: new Date().toISOString() }, "id = $1", [existing.id]);
    } else {
      await insertOne("reviews", { user_id: user.id, course_id: courseId, rating, comment });
    }

    // المشغل في قاعدة البيانات يعيد حساب rating/rating_count — نرجع القيم الفعلية
    const course = await queryOne<{ rating: number; rating_count: number }>(
      "SELECT rating, rating_count FROM courses WHERE id = $1",
      [courseId],
    );

    return NextResponse.json({
      success: true,
      updated: !!existing,
      courseRating: Number(course?.rating ?? 0),
      ratingCount: Number(course?.rating_count ?? 0),
    });
  } catch (err) {
    console.error("Reviews POST error:", err);
    return NextResponse.json({ error: "حدث خطأ في حفظ التقييم" }, { status: 500 });
  }
}
