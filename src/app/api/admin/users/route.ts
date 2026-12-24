/**
 * PATCH /api/admin/users
 *
 * إجراءات الإدارة الحقيقية على المستخدمين والمدرسين:
 * - تغيير حالة المستخدم: { userId, status: 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'PENDING' }
 * - اعتماد/إلغاء اعتماد مدرس: { teacherId, approved: boolean }
 * ADMIN فقط.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

const VALID_STATUSES = ["ACTIVE", "PENDING", "SUSPENDED", "BANNED"];

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getSessionUser(request);
    if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (admin.role !== "ADMIN") {
      return NextResponse.json({ error: "متاح للإدارة فقط" }, { status: 403 });
    }

    const body = await request.json();
    const { userId, teacherId, status, approved } = body ?? {};

    if (teacherId !== undefined && approved !== undefined) {
      const t = await queryOne(
        `UPDATE teachers SET approved = $1, updated_at = NOW() WHERE id = $2 RETURNING id, approved`,
        [!!approved, teacherId],
      );
      if (!t) return NextResponse.json({ error: "المدرس غير موجود" }, { status: 404 });
      return NextResponse.json({ success: true, teacher: t });
    }

    if (userId && status) {
      if (!VALID_STATUSES.includes(status)) {
        return NextResponse.json({ error: "حالة غير صحيحة" }, { status: 400 });
      }
      if (userId === admin.id && status !== "ACTIVE") {
        return NextResponse.json({ error: "لا يمكن تعليق حسابك الإداري" }, { status: 400 });
      }
      const u = await queryOne(
        `UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, status`,
        [status, userId],
      );
      if (!u) return NextResponse.json({ error: "المستخدم غير موجود" }, { status: 404 });
      return NextResponse.json({ success: true, user: u });
    }

    return NextResponse.json({ error: "طلب غير صحيح" }, { status: 400 });
  } catch (err) {
    console.error("Admin users error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
