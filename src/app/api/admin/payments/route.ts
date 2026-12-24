/**
 * GET   /api/admin/payments — كل عمليات الدفع الفعلية (الأدمن فقط)
 *         ?status=PENDING لفلترة الطلبات قيد المراجعة
 * PATCH /api/admin/payments — تأكيد أو رفض عملية دفع فعلياً:
 *         { paymentId, action: "confirm" | "reject" }
 *
 * التأكيد: payment → COMPLETED + إنشاء اشتراك فعلي للطالب + توزيع إيراد
 *          المدرس (85%) ورسوم المنصة (15%) + إشعار حقيقي للطالب.
 * الرفض:  payment → FAILED + إشعار للطالب بضرورة مراجعة رقم التحويل.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, queryOne, insertOne, updateOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "متاح للأدمن فقط" }, { status: 403 });
    }

    const status = new URL(request.url).searchParams.get("status");
    const params: unknown[] = [];
    let where = "";
    if (status && ["PENDING", "COMPLETED", "FAILED", "REFUNDED"].includes(status)) {
      params.push(status);
      where = `WHERE p.status = $1`;
    }

    const rows = await queryMany(
      `SELECT p.id, p.amount, p.currency, p.method, p.status, p.provider_ref, p.note,
              p.created_at, p.updated_at,
              c.title AS course_title, c.id AS course_id,
              u.name AS student_name, u.email AS student_email
       FROM payments p
       LEFT JOIN courses c ON c.id = p.course_id
       LEFT JOIN users u ON u.id = p.user_id
       ${where}
       ORDER BY
         CASE p.status WHEN 'PENDING' THEN 0 ELSE 1 END,
         p.created_at DESC
       LIMIT 100`,
      params,
    );

    const summary = await queryOne<{ pending: string; completed_amount: string | null; completed_count: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'PENDING') AS pending,
         COALESCE(SUM(amount) FILTER (WHERE status = 'COMPLETED'), 0) AS completed_amount,
         COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed_count
       FROM payments`,
    );

    return NextResponse.json({
      payments: rows.map((r) => ({
        id: r.id,
        amount: Number(r.amount),
        currency: r.currency,
        method: r.method,
        status: r.status,
        reference: r.provider_ref,
        note: r.note,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        courseTitle: r.course_title,
        courseId: r.course_id,
        studentName: r.student_name,
        studentEmail: r.student_email,
      })),
      summary: {
        pendingCount: Number(summary?.pending ?? 0),
        completedTotal: Number(summary?.completed_amount ?? 0),
        completedCount: Number(summary?.completed_count ?? 0),
      },
    });
  } catch (err) {
    console.error("Admin payments GET error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "متاح للأدمن فقط" }, { status: 403 });
    }

    const body = await request.json();
    const paymentId = typeof body?.paymentId === "string" ? body.paymentId : "";
    const action = typeof body?.action === "string" ? body.action : "";
    if (!paymentId || !["confirm", "reject"].includes(action)) {
      return NextResponse.json({ error: "بيانات غير صحيحة" }, { status: 400 });
    }

    const payment = await queryOne<{
      id: string; user_id: string; course_id: string | null; amount: number; status: string;
    }>(
      `SELECT id, user_id, course_id, amount, status FROM payments WHERE id = $1`,
      [paymentId],
    );
    if (!payment) return NextResponse.json({ error: "عملية الدفع غير موجودة" }, { status: 404 });
    if (payment.status !== "PENDING") {
      return NextResponse.json({ error: "تم التعامل مع هذه العملية مسبقاً" }, { status: 409 });
    }
    if (!payment.course_id) {
      return NextResponse.json({ error: "عملية دفع غير مرتبطة بكورس" }, { status: 400 });
    }

    if (action === "confirm") {
      // 1) تحديث حالة الدفع + توزيع الإيراد فعلياً
      await updateOne(
        "payments",
        {
          status: "COMPLETED",
          teacher_share: Math.round(Number(payment.amount) * 0.85 * 100) / 100,
          platform_fee: Math.round(Number(payment.amount) * 0.15 * 100) / 100,
        },
        "id = $1",
        [paymentId],
      );

      // 2) إنشاء الاشتراك الفعلي (إن لم يكن موجوداً)
      const student = await queryOne("SELECT id FROM students WHERE user_id = $1", [payment.user_id]);
      if (student) {
        const existing = await queryOne(
          `SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2`,
          [student.id, payment.course_id],
        );
        if (!existing) {
          const enrollment = await insertOne("enrollments", {
            student_id: student.id,
            course_id: payment.course_id,
            user_id: payment.user_id,
            payment_id: paymentId,
            price_paid: Number(payment.amount),
            is_active: true,
          });
          if (enrollment) {
            await updateOne("payments", { enrollment_id: enrollment.id }, "id = $1", [paymentId]);
            await queryOne(
              "UPDATE courses SET student_count = COALESCE(student_count, 0) + 1 WHERE id = $1",
              [payment.course_id],
            ).catch(() => null);
          }
        } else {
          await updateOne(
            "enrollments",
            { is_active: true, payment_id: paymentId, price_paid: Number(payment.amount) },
            "id = $1",
            [existing.id],
          );
        }
      }

      // 3) إشعار حقيقي للطالب
      const course = await queryOne<{ title: string }>("SELECT title FROM courses WHERE id = $1", [payment.course_id]);
      await insertOne("notifications", {
        user_id: payment.user_id,
        title: "تم تأكيد الدفع وتفعيل اشتراكك",
        message: `تم تأكيد عملية الدفع (${payment.amount} ج.م) وتفعيل اشتراكك في كورس "${course?.title ?? ""}" — ابدأ المشاهدة الآن!`,
        type: "PAYMENT",
        link: payment.course_id ? `/course/${payment.course_id}` : null,
      }).catch(() => null);

      return NextResponse.json({ success: true, status: "COMPLETED" });
    }

    // reject
    await updateOne("payments", { status: "FAILED" }, "id = $1", [paymentId]);
    await insertOne("notifications", {
      user_id: payment.user_id,
      title: "تم رفض عملية الدفع",
      message: "لم نتمكن من تأكيد عملية التحويل — تأكد من رقم العملية والمبلغ وحاول مرة أخرى، أو تواصل مع الدعم.",
      type: "WARNING",
    }).catch(() => null);

    return NextResponse.json({ success: true, status: "FAILED" });
  } catch (err) {
    console.error("Admin payments PATCH error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
