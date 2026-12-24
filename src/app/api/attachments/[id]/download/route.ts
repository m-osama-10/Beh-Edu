/**
 * GET /api/attachments/[id]/download
 *
 * Returns a temporary download URL for a lesson attachment.
 * Students must be enrolled in the course (or the course's teacher / admin).
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";
import { createDownloadUrl } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const attachment = await queryOne<{
      file_url: string;
      course_id: string;
      teacher_id: string;
      is_downloadable: boolean;
    }>(
      `SELECT a.file_url, a.is_downloadable,
              c.id AS course_id, c.teacher_id
       FROM lesson_attachments a
       JOIN lessons l ON l.id = a.lesson_id
       JOIN sections s ON s.id = l.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE a.id = $1`,
      [id],
    );
    if (!attachment) {
      return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
    }

    if (user.role === "STUDENT") {
      const isEnrolled = await queryOne(
        `SELECT e.id FROM enrollments e
         JOIN students st ON st.id = e.student_id
         WHERE st.user_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
        [user.id, attachment.course_id],
      );
      if (!isEnrolled) {
        return NextResponse.json({ error: "غير مسجل في هذا الكورس" }, { status: 403 });
      }
    } else if (user.role === "TEACHER") {
      const teacher = await getTeacherForUser(user.id);
      if (!teacher || teacher.id !== attachment.teacher_id) {
        return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
      }
    }

    const url = await createDownloadUrl(attachment.file_url, 1800);
    return NextResponse.json({
      url,
      downloadUrl: `${url}${url.includes("?") ? "&" : "?"}download=1`,
      expiresIn: 1800,
    });
  } catch (err) {
    console.error("Attachment download error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
