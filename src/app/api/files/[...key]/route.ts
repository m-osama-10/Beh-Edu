/**
 * GET /api/files/{key...}
 *
 * Serves files stored in local storage mode (.data/uploads).
 * - Requires a logged-in session.
 * - Full HTTP Range support so <video> seeking works (206 Partial Content).
 * - ?download=1 forces a file download instead of inline playback.
 */
import { NextRequest, NextResponse } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { getSessionUser } from "@/lib/session";
import { sanitizeKey, localPathForKey, LOCAL_STORAGE_ROOT, contentTypeForKey } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ key: string[] }> },
) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { key } = await params;
    const safeKey = sanitizeKey((key ?? []).join("/"));
    const filePath = localPathForKey(safeKey);
    if (!filePath.startsWith(LOCAL_STORAGE_ROOT + path.sep)) {
      return NextResponse.json({ error: "مسار غير صالح" }, { status: 400 });
    }

    const info = await stat(filePath).catch(() => null);
    if (!info || !info.isFile()) {
      return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
    }

    const contentType = contentTypeForKey(safeKey);
    const forceDownload = request.nextUrl.searchParams.get("download") === "1";
    const fileName = safeKey.split("/").pop() ?? "file";
    const disposition = forceDownload
      ? `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
      : "inline";

    const range = request.headers.get("range");
    const baseHeaders: Record<string, string> = {
      "Content-Type": contentType,
      "Content-Disposition": disposition,
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=0, no-cache",
    };

    if (range) {
      // Parse "bytes=start-end" (suffix ranges "bytes=-N" supported too)
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const [, startRaw, endRaw] = match;
        let start = startRaw ? parseInt(startRaw, 10) : 0;
        let end = endRaw ? parseInt(endRaw, 10) : info.size - 1;
        if (Number.isNaN(start)) start = 0;
        if (Number.isNaN(end) || end >= info.size) end = info.size - 1;
        if (start > end || start >= info.size) {
          return new NextResponse(null, {
            status: 416,
            headers: { "Content-Range": `bytes */${info.size}` },
          });
        }
        const stream = createReadStream(filePath, { start, end });
        return new NextResponse(
          Readable.toWeb(stream) as unknown as ReadableStream,
          {
            status: 206,
            headers: {
              ...baseHeaders,
              "Content-Range": `bytes ${start}-${end}/${info.size}`,
              "Content-Length": String(end - start + 1),
            },
          },
        );
      }
    }

    const stream = createReadStream(filePath);
    return new NextResponse(
      Readable.toWeb(stream) as unknown as ReadableStream,
      {
        status: 200,
        headers: { ...baseHeaders, "Content-Length": String(info.size) },
      },
    );
  } catch (err) {
    console.error("Local file GET error:", err);
    return NextResponse.json({ error: "حدث خطأ في قراءة الملف" }, { status: 500 });
  }
}
