/**
 * PATCH /api/sections/[sectionId]
 * DELETE /api/sections/[sectionId]
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne, updateOne, deleteRows } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";

async function verifyOwnership(
  sectionId: string,
  userId: string,
  userRole: string,
): Promise<{ ok: boolean; status?: number; msg?: string }> {
  const section = await queryOne<{ teacher_id: string }>(
    `SELECT c.teacher_id
     FROM sections s
     JOIN courses c ON c.id = s.course_id
     WHERE s.id = $1`,
    [sectionId],
  );
  if (!section) return { ok: false, status: 404, msg: "القسم غير موجود" };
  if (userRole === "ADMIN") return { ok: true };
  const teacher = await getTeacherForUser(userId);
  if (!teacher || teacher.id !== section.teacher_id) {
    return { ok: false, status: 403, msg: "غير مصرح" };
  }
  return { ok: true };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sectionId: string }> },
) {
  try {
    const { sectionId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const check = await verifyOwnership(sectionId, user.id, user.role);
    if (!check.ok) return NextResponse.json({ error: check.msg }, { status: check.status! });

    const body = await request.json();
    const update: Record<string, unknown> = {};
    if (body.title !== undefined) update.title = body.title;
    if (body.description !== undefined) update.description = body.description;
    if (body.sort_order !== undefined) update.sort_order = body.sort_order;
    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: "لا توجد حقول للتحديث" }, { status: 400 });
    }

    const section = await updateOne("sections", update, "id = $1", [sectionId]);
    return NextResponse.json({ section });
  } catch (err) {
    console.error("Update section error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ sectionId: string }> },
) {
  try {
    const { sectionId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const check = await verifyOwnership(sectionId, user.id, user.role);
    if (!check.ok) return NextResponse.json({ error: check.msg }, { status: check.status! });

    await deleteRows("sections", "id = $1", [sectionId]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete section error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
