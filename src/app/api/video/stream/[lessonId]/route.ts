/**
 * GET /api/video/stream/[lessonId]
 *
 * Returns a playable URL for the lesson video:
 *  - HLS playlist (encrypted) when processed → type: "hls"
 *  - Original MP4 otherwise                   → type: "mp4"
 *
 * Access rules:
 *  - ADMIN: always allowed
 *  - TEACHER: only for lessons inside their own courses
 *  - STUDENT: must be enrolled in the course (or lesson.is_preview = true)
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser, getStudentForUser, getTeacherForUser } from "@/lib/session";
import { createDownloadUrl, getStorageMode } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lessonId: string }> },
) {
  try {
    const { lessonId } = await params;
    if (!lessonId) {
      return NextResponse.json({ error: "lessonId مطلوب" }, { status: 400 });
    }

    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح — سجل الدخول أولاً" }, { status: 401 });
    }

    // Lesson + course context
    const lessonRow = await queryOne<{
      id: string;
      is_preview: boolean;
      course_id: string;
      teacher_id: string;
    }>(
      `SELECT l.id, l.is_preview, c.id AS course_id, c.teacher_id
       FROM lessons l
       JOIN sections s ON s.id = l.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE l.id = $1`,
      [lessonId],
    );
    if (!lessonRow) {
      return NextResponse.json({ error: "الدرس غير موجود" }, { status: 404 });
    }

    if (user.role === "TEACHER") {
      const teacher = await getTeacherForUser(user.id);
      if (!teacher || teacher.id !== lessonRow.teacher_id) {
        return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
      }
    } else if (user.role === "STUDENT") {
      const isEnrolled = await queryOne(
        `SELECT e.id FROM enrollments e
         JOIN students st ON st.id = e.student_id
         WHERE st.user_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
        [user.id, lessonRow.course_id],
      );
      if (!isEnrolled && !lessonRow.is_preview) {
        return NextResponse.json(
          { error: "غير مسجل في هذا الكورس", code: "NOT_ENROLLED" },
          { status: 403 },
        );
      }
    }

    // Video row
    const video = await queryOne<{
      r2_key: string | null;
      original_url: string | null;
      hls_playlist_url: string | null;
      status: string;
    }>(
      "SELECT r2_key, original_url, hls_playlist_url, status FROM videos WHERE lesson_id = $1",
      [lessonId],
    );
    if (!video) {
      return NextResponse.json({ error: "لا يوجد فيديو مرفوع لهذا الدرس", code: "NO_VIDEO" }, { status: 404 });
    }

    const mode = getStorageMode();

    // Prefer HLS (encrypted) when available; in R2 mode the playlist is
    // re-served through /api/video/playlist so every segment gets its own
    // signed URL. In local mode relative segment paths resolve naturally.
    if (video.hls_playlist_url) {
      const url =
        mode === "r2"
          ? `/api/video/playlist/${lessonId}`
          : await createDownloadUrl(video.hls_playlist_url, 7200);
      return NextResponse.json({ url, type: "hls", expiresIn: 7200, storageMode: mode });
    }

    const videoKey = video.r2_key || video.original_url;
    if (!videoKey) {
      return NextResponse.json({ error: "ملف الفيديو مفقود", code: "NO_VIDEO" }, { status: 404 });
    }

    const url = await createDownloadUrl(videoKey, 7200);
    return NextResponse.json({ url, type: "mp4", expiresIn: 7200, storageMode: mode });
  } catch (error) {
    console.error("Stream URL error:", error);
    return NextResponse.json({ error: "فشل توليد رابط التشغيل" }, { status: 500 });
  }
}
