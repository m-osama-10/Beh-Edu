/**
 * POST /api/courses/[id]/enroll
 *
 * Enroll the current student in a course.
 * MVP: free / demo enrollment — creates the enrollment row directly.
 * When payments are integrated, this route will gate on a completed payment.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne, insertOne } from "@/lib/db-direct";
import { getSessionUser, getStudentForUser } from "@/lib/session";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: courseId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    if (user.role === "ADMIN" || user.role === "TEACHER") {
      return NextResponse.json({ enrolled: true });
    }

    const enrollment = await queryOne(
      `SELECT e.id FROM enrollments e
       JOIN students st ON st.id = e.student_id
       WHERE st.user_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
      [user.id, courseId],
    );
    return NextResponse.json({ enrolled: !!enrollment });
  } catch (err) {
    console.error("Enrollment check error:", err);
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
      return NextResponse.json({ error: "التسجيل متاح للطلاب فقط" }, { status: 403 });
    }

    const student = await getStudentForUser(user.id);
    if (!student) {
      return NextResponse.json({ error: "ملف الطالب غير موجود" }, { status: 404 });
    }

    const course = await queryOne<{ id: string; is_published: boolean; price: number }>(
      "SELECT id, is_published, price FROM courses WHERE id = $1",
      [courseId],
    );
    if (!course) {
      return NextResponse.json({ error: "الكورس غير موجود" }, { status: 404 });
    }

    const existing = await queryOne(
      `SELECT e.id FROM enrollments e
       JOIN students st ON st.id = e.student_id
       WHERE st.user_id = $1 AND e.course_id = $2`,
      [user.id, courseId],
    );
    if (existing) {
      return NextResponse.json({ success: true, alreadyEnrolled: true });
    }

    const enrollment = await insertOne("enrollments", {
      student_id: student.id,
      course_id: courseId,
      user_id: user.id,
      price_paid: 0,
      is_active: true,
    });

    // Increment course student count (best effort)
    await queryOne(
      "UPDATE courses SET student_count = COALESCE(student_count, 0) + 1 WHERE id = $1 RETURNING id",
      [courseId],
    ).catch(() => null);

    return NextResponse.json({ success: true, enrollment }, { status: 201 });
  } catch (err) {
    console.error("Enroll error:", err);
    return NextResponse.json({ error: "حدث خطأ في التسجيل" }, { status: 500 });
  }
}
