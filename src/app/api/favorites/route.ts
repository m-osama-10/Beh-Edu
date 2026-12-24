/**
 * GET  /api/favorites        — كورسات المفضلة الفعلية للطالب
 * POST /api/favorites        — إضافة كورس للمفضلة { courseId }
 * DELETE /api/favorites?courseId=... — إزالة من المفضلة
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, queryOne, insertOne, deleteRows } from "@/lib/db-direct";
import { getSessionUser, getStudentForUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const rows = await queryMany(
      `SELECT c.id, c.title, c.slug, c.description, c.cover_image_url, c.price,
              c.discount_price, c.rating, c.rating_count, c.student_count,
              c.total_lessons, c.total_duration, c.level, c.is_published, c.is_featured,
              json_build_object('id', sub.id, 'name', sub.name, 'name_en', sub.name_en, 'icon', sub.icon, 'color', sub.color) AS subject,
              CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
                'id', t.id, 'title', t.title, 'specialization', t.specialization,
                'rating', t.rating, 'total_students', t.total_students,
                'name', u.name, 'avatarUrl', u.avatar_url
              ) END AS teacher
       FROM favorites f
       JOIN courses c ON c.id = f.course_id
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN teachers t ON t.id = c.teacher_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [user.id],
    );

    return NextResponse.json({
      favorites: rows.map((r) => r.id),
      courses: rows,
    });
  } catch (err) {
    console.error("Favorites error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const { courseId } = await request.json();
    if (!courseId) return NextResponse.json({ error: "معرّف الكورس مطلوب" }, { status: 400 });

    const student = await getStudentForUser(user.id);
    if (!student) return NextResponse.json({ error: "ملف الطالب غير موجود" }, { status: 404 });

    const existing = await queryOne("SELECT id FROM favorites WHERE user_id = $1 AND course_id = $2", [
      user.id,
      courseId,
    ]);
    if (existing) {
      return NextResponse.json({ success: true, isFavorite: true, alreadyFavorite: true });
    }

    await insertOne("favorites", {
      user_id: user.id,
      student_id: student.id,
      course_id: courseId,
    });
    return NextResponse.json({ success: true, isFavorite: true }, { status: 201 });
  } catch (err) {
    console.error("Add favorite error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const courseId = searchParams.get("courseId");
    if (!courseId) return NextResponse.json({ error: "معرّف الكورس مطلوب" }, { status: 400 });

    const deleted = await deleteRows("favorites", "user_id = $1 AND course_id = $2", [user.id, courseId]);
    return NextResponse.json({ success: true, isFavorite: false, deleted });
  } catch (err) {
    console.error("Remove favorite error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
