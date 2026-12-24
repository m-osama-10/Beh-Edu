/**
 * PUT /api/storage/put/{key...}
 *
 * Local storage mode upload endpoint. Streams the request body straight
 * to disk under .data/uploads — never loads the whole file in memory.
 * Requires a logged-in session.
 */
import { NextRequest, NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, unlink, rename } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { getSessionUser } from "@/lib/session";
import { sanitizeKey, localPathForKey, LOCAL_STORAGE_ROOT } from "@/lib/storage";

export const runtime = "nodejs";
// Vercel serverless limit (Hobby plan caps at 60s; larger uploads stream
// from the browser directly to R2 in production, so this is only a fallback)
export const maxDuration = 60;

export async function PUT(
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

    // Defense in depth: the resolved path must stay inside the storage root
    const filePath = localPathForKey(safeKey);
    if (!filePath.startsWith(LOCAL_STORAGE_ROOT + path.sep)) {
      return NextResponse.json({ error: "مسار غير صالح" }, { status: 400 });
    }

    await mkdir(path.dirname(filePath), { recursive: true });

    if (!request.body) {
      return NextResponse.json({ error: "لا يوجد محتوى للرفع" }, { status: 400 });
    }

    const tmpPath = `${filePath}.uploading`;
    try {
      await pipeline(
        Readable.fromWeb(request.body as Parameters<typeof Readable.fromWeb>[0]),
        createWriteStream(tmpPath),
      );
      // Atomic move so partial uploads never appear as complete files
      await rename(tmpPath, filePath);
    } catch (err) {
      await unlink(tmpPath).catch(() => {});
      throw err;
    }

    return NextResponse.json({ ok: true, key: safeKey });
  } catch (err) {
    console.error("Local storage PUT error:", err);
    return NextResponse.json(
      { error: "فشل حفظ الملف: " + (err as Error).message },
      { status: 500 },
    );
  }
}
