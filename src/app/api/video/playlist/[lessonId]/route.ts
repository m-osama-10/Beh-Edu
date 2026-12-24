/**
 * GET /api/video/playlist/[lessonId]
 *
 * Serves the HLS playlist for a lesson with every segment URI rewritten to
 * its own presigned URL (R2 mode). This is what makes encrypted HLS work on
 * object storage without a public bucket. Local mode serves the playlist
 * file directly — relative segment paths resolve through /api/files.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";
import { getStorageMode } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ lessonId: string }> },
) {
  try {
    const { lessonId } = await params;
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const lessonRow = await queryOne<{ course_id: string; teacher_id: string }>(
      `SELECT c.id AS course_id, c.teacher_id
       FROM lessons l
       JOIN sections s ON s.id = l.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE l.id = $1`,
      [lessonId],
    );
    if (!lessonRow) {
      return NextResponse.json({ error: "الدرس غير موجود" }, { status: 404 });
    }

    if (user.role === "STUDENT") {
      const isEnrolled = await queryOne(
        `SELECT e.id FROM enrollments e
         JOIN students st ON st.id = e.student_id
         WHERE st.user_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
        [user.id, lessonRow.course_id],
      );
      if (!isEnrolled) {
        return NextResponse.json({ error: "غير مسجل في هذا الكورس" }, { status: 403 });
      }
    } else if (user.role === "TEACHER") {
      const teacher = await getTeacherForUser(user.id);
      if (!teacher || teacher.id !== lessonRow.teacher_id) {
        return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
      }
    }

    const video = await queryOne<{ hls_playlist_url: string | null }>(
      "SELECT hls_playlist_url FROM videos WHERE lesson_id = $1",
      [lessonId],
    );
    if (!video?.hls_playlist_url) {
      return NextResponse.json({ error: "لا توجد قائمة تشغيل HLS" }, { status: 404 });
    }

    const playlistKey = video.hls_playlist_url;
    const mode = getStorageMode();

    if (mode === "local") {
      const { localPathForKey, contentTypeForKey } = await import("@/lib/storage");
      const { createReadStream } = await import("fs");
      const { stat } = await import("fs/promises");
      const { Readable } = await import("stream");
      const filePath = localPathForKey(playlistKey);
      const info = await stat(filePath).catch(() => null);
      if (!info) {
        return NextResponse.json({ error: "قائمة التشغيل غير موجودة" }, { status: 404 });
      }
      return new NextResponse(
        Readable.toWeb(createReadStream(filePath)) as unknown as ReadableStream,
        {
          headers: {
            "Content-Type": contentTypeForKey(playlistKey),
            "Cache-Control": "private, no-cache",
          },
        },
      );
    }

    // R2 mode: fetch playlist text, re-sign each segment URI
    const { getPresignedDownloadUrl } = await import("@/lib/r2");
    const playlistDir = playlistKey.substring(0, playlistKey.lastIndexOf("/") + 1);
    const signed = await getPresignedDownloadUrl(playlistKey, 7200);
    const res = await fetch(signed);
    if (!res.ok) {
      return NextResponse.json({ error: "فشل قراءة قائمة التشغيل" }, { status: 502 });
    }
    const text = await res.text();

    const lines = text.split("\n").map(async (line) => {
      const trimmed = line.trim();
      if (
        !trimmed ||
        trimmed.startsWith("#") ||
        /^[a-z]+:\/\//i.test(trimmed) // already absolute (keys, maps)
      ) {
        // Rewrite #EXT-X-KEY IV lines stay as-is; URI="..." needs signing
        const keyUriMatch = /URI="([^"]+)"/.exec(trimmed);
        if (keyUriMatch && trimmed.startsWith("#EXT-X-KEY")) {
          const segKey = playlistDir + keyUriMatch[1];
          const signedKey = await getPresignedDownloadUrl(segKey, 7200);
          return line.replace(keyUriMatch[1], signedKey);
        }
        return line;
      }
      const signedSeg = await getPresignedDownloadUrl(playlistDir + trimmed, 7200);
      return signedSeg;
    });

    const resolved = await Promise.all(lines);
    return new NextResponse(resolved.join("\n"), {
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (error) {
    console.error("Playlist error:", error);
    return NextResponse.json({ error: "فشل توليد قائمة التشغيل" }, { status: 500 });
  }
}
