/**
 * GET /api/student/courses
 *
 * Real courses the logged-in student is enrolled in, with sections +
 * lessons so the dashboard can show progress and "continue watching".
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";
import { getSessionUser, getStudentForUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "STUDENT") {
      return NextResponse.json({ error: "مخصص للطلاب فقط" }, { status: 403 });
    }

    const student = await getStudentForUser(user.id);
    if (!student) {
      return NextResponse.json({ courses: [] });
    }

    const courses = await queryMany<Record<string, unknown>>(
      `SELECT c.*,
              e.id AS enrollment_id, e.progress AS enrollment_progress,
              e.last_watched_lesson_id, e.enrolled_at,
              json_build_object('id', sub.id, 'name', sub.name, 'icon', sub.icon, 'color', sub.color) AS subject,
              json_build_object('id', gr.id, 'name', gr.name) AS grade,
              CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
                'id', t.id, 'name', u.name, 'avatarUrl', u.avatar_url, 'title', t.title
              ) END AS teacher
       FROM enrollments e
       JOIN students st ON st.id = e.student_id
       JOIN courses c ON c.id = e.course_id
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN grades gr ON gr.id = c.grade_id
       LEFT JOIN teachers t ON t.id = c.teacher_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE st.user_id = $1 AND e.is_active = TRUE
       ORDER BY e.enrolled_at DESC`,
      [user.id],
    );

    // Attach sections + lessons for each course
    const enriched = await Promise.all(
      courses.map(async (course) => {
        const courseId = course.id as string;
        const sections = await queryMany<Record<string, unknown>>(
          "SELECT * FROM sections WHERE course_id = $1 ORDER BY sort_order ASC",
          [courseId],
        );
        const sectionsWithLessons = await Promise.all(
          sections.map(async (section) => {
            const lessons = await queryMany<Record<string, unknown>>(
              `SELECT l.id, l.title, l.description, l.duration, l.is_preview, l.sort_order,
                      v.hls_playlist_url IS NOT NULL AS has_hls,
                      (v.r2_key IS NOT NULL OR v.original_url IS NOT NULL OR v.hls_playlist_url IS NOT NULL) AS has_video
               FROM lessons l
               LEFT JOIN videos v ON v.lesson_id = l.id
               WHERE l.section_id = $1
               ORDER BY l.sort_order ASC`,
              [section.id as string],
            );
            return { ...section, lessons };
          }),
        );
        return { ...course, sections: sectionsWithLessons };
      }),
    );

    return NextResponse.json({ courses: enriched });
  } catch (err) {
    console.error("Student courses error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
