/**
 * PATCH /api/lessons/[lessonId]
 * DELETE /api/lessons/[lessonId]
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne, updateOne, deleteRows } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";

async function verifyLessonOwnership(
  lessonId: string,
  userId: string,
  userRole: string,
): Promise<{ ok: boolean; status?: number; msg?: string }> {
  const lesson = await queryOne<{ teacher_id: string }>(
    `SELECT c.teacher_id
     FROM lessons l
     JOIN sections s ON s.id = l.section_id
     JOIN courses c ON c.id = s.course_id
     WHERE l.id = $1`,
    [lessonId],
  );
  if (!lesson) return { ok: false, status: 404, msg: "الدرس غير موجود" };
  if (userRole === "ADMIN") return { ok: true };
  const teacher = await getTeacherForUser(userId);
  if (!teacher || teacher.id !== lesson.teacher_id) {
    return { ok: false, status: 403, msg: "غير مصرح" };
  }
  return { ok: true };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ lessonId: string }> },
) {
  try {
    const { lessonId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const check = await verifyLessonOwnership(lessonId, user.id, user.role);
    if (!check.ok) return NextResponse.json({ error: check.msg }, { status: check.status! });

    const body = await request.json();
    const allowed = ["title", "description", "duration", "is_preview", "is_published", "sort_order"];
    const update: Record<string, unknown> = {};
    for (const k of allowed) {
      if (body[k] !== undefined) update[k] = body[k];
    }
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "لا توجد حقول للتحديث" }, { status: 400 });
    }

    const lesson = await updateOne("lessons", update, "id = $1", [lessonId]);
    return NextResponse.json({ lesson });
  } catch (err) {
    console.error("Update lesson error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ lessonId: string }> },
) {
  try {
    const { lessonId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const check = await verifyLessonOwnership(lessonId, user.id, user.role);
    if (!check.ok) return NextResponse.json({ error: check.msg }, { status: check.status! });

    await deleteRows("lessons", "id = $1", [lessonId]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete lesson error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
