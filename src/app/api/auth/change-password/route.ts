/**
 * POST /api/auth/change-password
 *
 * تغيير كلمة المرور للمستخدم المسجل — يتحقق من كلمة المرور الحالية فعلياً.
 * { currentPassword, newPassword }
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne, updateOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";
import { compareSync, hashSync, genSaltSync } from "bcryptjs";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const body = await request.json();
    const { currentPassword, newPassword } = body ?? {};

    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "كلمتا المرور مطلوبتان" }, { status: 400 });
    }
    if (String(newPassword).length < 6) {
      return NextResponse.json({ error: "كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل" }, { status: 400 });
    }

    const row = await queryOne<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = $1",
      [user.id],
    );
    if (!row) return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });

    if (!compareSync(String(currentPassword), row.password_hash)) {
      return NextResponse.json({ error: "كلمة المرور الحالية غير صحيحة" }, { status: 400 });
    }

    const salt = genSaltSync(10);
    const passwordHash = hashSync(String(newPassword), salt);
    await updateOne("users", { password_hash: passwordHash }, "id = $1", [user.id]);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
