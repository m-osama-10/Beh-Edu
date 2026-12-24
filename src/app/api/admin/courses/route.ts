/**
 * PATCH /api/admin/courses
 *
 * إجراءات الإدارة على الكورسات: { courseId, isPublished?: boolean, isFeatured?: boolean }
 * ADMIN فقط.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getSessionUser(request);
    if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (admin.role !== "ADMIN") {
      return NextResponse.json({ error: "متاح للإدارة فقط" }, { status: 403 });
    }

    const body = await request.json();
    const { courseId, isPublished, isFeatured } = body ?? {};
    if (!courseId) return NextResponse.json({ error: "معرّف الكورس مطلوب" }, { status: 400 });

    const sets: string[] = [];
    const values: unknown[] = [];

    if (typeof isPublished === "boolean") {
      sets.push(`is_published = $${values.length + 1}`);
      values.push(isPublished);
    }
    if (typeof isFeatured === "boolean") {
      sets.push(`is_featured = $${values.length + 1}`);
      values.push(isFeatured);
    }
    if (sets.length === 0) {
      return NextResponse.json({ error: "لا يوجد تغييرات" }, { status: 400 });
    }

    sets.push("updated_at = NOW()");
    values.push(courseId);
    const course = await queryOne(
      `UPDATE courses SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING id, is_published, is_featured`,
      values,
    );
    if (!course) return NextResponse.json({ error: "الكورس غير موجود" }, { status: 404 });

    return NextResponse.json({ success: true, course });
  } catch (err) {
    console.error("Admin courses error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
