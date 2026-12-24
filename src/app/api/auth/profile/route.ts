/**
 * PATCH /api/auth/profile
 *
 * تحديث الملف الشخصي للمستخدم المسجل فعلياً: { name?, phone? }
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : null;
    const phone = typeof body?.phone === "string" && body.phone.trim() ? body.phone.trim() : null;

    if (name !== null && name.length < 2) {
      return NextResponse.json({ error: "الاسم يجب أن يكون حرفين على الأقل" }, { status: 400 });
    }
    if (phone !== null && !/^0\d{9,10}$/.test(phone.replace(/\s/g, ""))) {
      return NextResponse.json({ error: "رقم الهاتف غير صحيح" }, { status: 400 });
    }

    const updated = await queryOne(
      `UPDATE users SET
         name = COALESCE($1, name),
         phone = COALESCE($2, phone),
         updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, phone`,
      [name, phone, user.id],
    );
    if (!updated) return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });

    return NextResponse.json({ success: true, user: { name: updated.name, phone: updated.phone } });
  } catch (err) {
    console.error("Profile update error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
