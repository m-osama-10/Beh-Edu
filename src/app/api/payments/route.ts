/**
 * GET /api/payments — عمليات الدفع الفعلية للطالب الحالي (حالة كل طلب)
 * يعيد الطلبات قيد المراجعة والمكتملة والمرفوضة مع اسم الكورس.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const rows = await queryMany(
      `SELECT p.id, p.amount, p.currency, p.method, p.status, p.provider_ref,
              p.created_at, p.updated_at, c.title AS course_title, c.id AS course_id
       FROM payments p
       LEFT JOIN courses c ON c.id = p.course_id
       WHERE p.user_id = $1
       ORDER BY
         CASE p.status WHEN 'PENDING' THEN 0 ELSE 1 END,
         p.created_at DESC
       LIMIT 30`,
      [user.id],
    );

    return NextResponse.json({
      payments: rows.map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        currency: r.currency,
        method: r.method,
        status: r.status,
        reference: r.provider_ref,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        courseTitle: r.course_title,
        courseId: r.course_id,
      })),
    });
  } catch (err) {
    console.error("Payments GET error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
