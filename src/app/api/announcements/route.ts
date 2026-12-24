/**
 * GET  /api/announcements — إعلانات المدرس الحقيقية (مرتبة بالأحدث)
 * POST /api/announcements — إنشاء إعلان فعلي:
 *   { courseId, title, content }
 *   يتحقق من ملكية المدرس للكورس، يحفظ الإعلان في جدول announcements،
 *   ويرسل إشعاراً حقيقياً لكل طالب مسجل فعلاً في الكورس.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, queryOne, insertOne } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "TEACHER" && user.role !== "ADMIN") {
      return NextResponse.json({ error: "متابعة" }, { status: 403 });
    }

    const teacher = await getTeacherForUser(user.id);
    if (!teacher) return NextResponse.json({ announcements: [] });

    const rows = await queryMany(
      `SELECT a.id, a.title, a.content, a.is_pinned, a.created_at,
              c.id AS course_id, c.title AS course_title
       FROM announcements a
       LEFT JOIN courses c ON c.id = a.course_id
       WHERE a.teacher_id = $1
       ORDER BY a.created_at DESC
       LIMIT 30`,
      [teacher.id],
    );

    return NextResponse.json({
      announcements: rows.map((r) => ({
        id: r.id,
        title: r.title,
        content: r.content,
        isPinned: r.is_pinned,
        createdAt: r.created_at,
        courseId: r.course_id,
        courseTitle: r.course_title ?? "عام",
      })),
    });
  } catch (err) {
    console.error("Announcements GET error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "TEACHER" && user.role !== "ADMIN") {
      return NextResponse.json({ error: "الإعلانات متاحة للمدرسين فقط" }, { status: 403 });
    }

    const body = await request.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const content = typeof body?.content === "string" ? body.content.trim() : "";
    const courseId = typeof body?.courseId === "string" ? body.courseId : "";

    if (!title || title.length < 3) {
      return NextResponse.json({ error: "عنوان الإعلان مطلوب (3 أحرف على الأقل)" }, { status: 400 });
    }
    if (!content || content.length < 3) {
      return NextResponse.json({ error: "محتوى الإعلان مطلوب" }, { status: 400 });
    }
    if (!courseId) {
      return NextResponse.json({ error: "اختر الكورس المستهدف" }, { status: 400 });
    }

    const teacher = await getTeacherForUser(user.id);
    if (!teacher) return NextResponse.json({ error: "ملف المدرس غير موجود" }, { status: 404 });

    // التحقق من ملكية المدرس للكورس فعلياً
    const course = await queryOne(
      `SELECT id, title FROM courses WHERE id = $1 AND teacher_id = $2`,
      [courseId, teacher.id],
    );
    if (!course) {
      return NextResponse.json({ error: "الكورس غير موجود أو لا تملكه" }, { status: 404 });
    }

    // حفظ الإعلان
    const announcement = await insertOne("announcements", {
      teacher_id: teacher.id,
      course_id: courseId,
      title,
      content,
    });
    if (!announcement) {
      return NextResponse.json({ error: "فشل حفظ الإعلان" }, { status: 500 });
    }

    // إرسال إشعار حقيقي لكل طالب مسجل فعلاً في الكورس
    const students = await queryMany(
      `SELECT DISTINCT user_id FROM enrollments
       WHERE course_id = $1 AND is_active = TRUE`,
      [courseId],
    );

    let notified = 0;
    for (const s of students) {
      try {
        await insertOne("notifications", {
          user_id: s.user_id,
          title,
          message: content,
          type: "ANNOUNCEMENT",
          link: `/course/${courseId}`,
        });
        notified++;
      } catch {
        // نتجاهل فشل إشعار فردي ونكمل
      }
    }

    return NextResponse.json({
      success: true,
      announcement: {
        id: announcement.id,
        title,
        content,
        courseTitle: course.title,
      },
      notifiedStudents: notified,
    });
  } catch (err) {
    console.error("Announcements POST error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
