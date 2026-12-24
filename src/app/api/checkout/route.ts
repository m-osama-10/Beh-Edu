/**
 * POST /api/checkout — إتمام الشراء الفعلي للسلة كاملة
 * Body: { method: "VODAFONE_CASH"|"INSTAPAY"|…, reference: string, note?: string }
 *
 * السلوك الحقيقي:
 * - الكورسات المجانية (0 ج.م): تُفعّل فوراً (تسجيل فعلي في enrollments)
 * - الكورسات المدفوعة: تُسجّل كعملية دفع PENDING برقم تحويل فعلي،
 *   ويُفعّل الاشتراك تلقائياً عند تأكيد الأدمن للعملية.
 * - العناصر المسجل فيها الطالب مسبقاً تُحذف من السلة (تجاهل).
 * - السلة تُفرَّغ بعد المعالجة.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, queryOne, insertOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

const VALID_METHODS = ["VODAFONE_CASH", "ETISALAT_CASH", "ORANGE_CASH", "FAWRY", "CARD", "INSTAPAY"];

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "STUDENT") {
      return NextResponse.json({ error: "الشراء متاح للطلاب فقط" }, { status: 403 });
    }

    const body = await request.json();
    const method = typeof body?.method === "string" ? body.method : "";
    const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
    const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null;

    if (!VALID_METHODS.includes(method)) {
      return NextResponse.json({ error: "اختر وسيلة دفع صحيحة" }, { status: 400 });
    }
    if (!reference || reference.length < 4) {
      return NextResponse.json({ error: "أدخل رقم عملية التحويل (4 أرقام/أحرف على الأقل)" }, { status: 400 });
    }

    // السلة الفعلية مع الأسعار
    const items = await queryMany(
      `SELECT ci.id AS cart_item_id, c.id AS course_id, c.title,
              c.price, c.discount_price
       FROM cart_items ci
       JOIN courses c ON c.id = ci.course_id
       WHERE ci.user_id = $1 AND c.is_published = TRUE
       ORDER BY ci.created_at ASC`,
      [user.id],
    );
    if (items.length === 0) {
      return NextResponse.json({ error: "السلة فارغة" }, { status: 400 });
    }

    const student = await queryOne("SELECT id FROM students WHERE user_id = $1", [user.id]);
    if (!student) {
      return NextResponse.json({ error: "ملف الطالب غير موجود" }, { status: 404 });
    }

    const activated: Array<{ courseId: string; title: string }> = [];
    const pending: Array<{ courseId: string; title: string; amount: number }> = [];
    const skipped: Array<{ courseId: string; title: string }> = [];

    for (const item of items) {
      // مسجل مسبقاً؟ تجاهل واحذف من السلة
      const enrolled = await queryOne(
        `SELECT e.id FROM enrollments e
         WHERE e.student_id = $1 AND e.course_id = $2`,
        [student.id, item.course_id],
      );
      if (enrolled) {
        skipped.push({ courseId: item.course_id, title: item.title });
        await queryOne("DELETE FROM cart_items WHERE id = $1", [item.cart_item_id]);
        continue;
      }

      const finalPrice =
        item.discount_price !== null && Number(item.discount_price) < Number(item.price)
          ? Number(item.discount_price)
          : Number(item.price);

      // كورس مجاني → تفعيل فوري فعلي
      if (finalPrice <= 0) {
        const enrollment = await insertOne("enrollments", {
          student_id: student.id,
          course_id: item.course_id,
          user_id: user.id,
          payment_id: null,
          price_paid: 0,
          is_active: true,
        });
        if (!enrollment) throw new Error("فشل تفعيل الاشتراك المجاني");
        await queryOne(
          "UPDATE courses SET student_count = COALESCE(student_count, 0) + 1 WHERE id = $1",
          [item.course_id],
        ).catch(() => null);
        await insertOne("notifications", {
          user_id: user.id,
          title: "تم تفعيل اشتراكك",
          message: `أصبحت مسجلاً في كورس "${item.title}". ابدأ المشاهدة الآن!`,
          type: "SUCCESS",
          link: `/course/${item.course_id}`,
        }).catch(() => null);
        activated.push({ courseId: item.course_id, title: item.title });
      } else {
        // كورس مدفوع → عملية دفع قيد التأكيد
        const payment = await insertOne("payments", {
          user_id: user.id,
          enrollment_id: null,
          course_id: item.course_id,
          amount: finalPrice,
          currency: "EGP",
          method,
          status: "PENDING",
          provider_ref: reference,
          note,
        });
        if (!payment) throw new Error("فشل تسجيل عملية الدفع");
        pending.push({ courseId: item.course_id, title: item.title, amount: finalPrice });
      }

      await queryOne("DELETE FROM cart_items WHERE id = $1", [item.cart_item_id]);
    }

    return NextResponse.json({
      success: true,
      activated,
      pending,
      skipped,
      message:
        pending.length > 0
          ? `تم إرسال ${pending.length} عملية دفع للمراجعة — سيُفعّل اشتراكك بعد تأكيد الأدمن`
          : "تم تفعيل اشتراكاتك فوراً",
    });
  } catch (err) {
    console.error("Checkout error:", err);
    return NextResponse.json({ error: "حدث خطأ أثناء إتمام الشراء" }, { status: 500 });
  }
}
