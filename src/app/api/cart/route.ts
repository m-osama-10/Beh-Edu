/**
 * GET    /api/cart — سلة الطالب الفعلية من قاعدة البيانات (مع الأسعار والإجمالي)
 * POST   /api/cart — إضافة كورس للسلة { courseId }
 *          شروط حقيقية: طالب مسجل، الكورس منشور، غير مسجل فيه فعلاً، غير موجود بالسلة
 * DELETE /api/cart?courseId=… — إزالة من السلة (بدون courseId = تفريغ السلة)
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, queryOne, insertOne } from "@/lib/db-direct";
import { getSessionUser, getStudentForUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const items = await queryMany(
      `SELECT ci.id AS cart_item_id, ci.created_at AS added_at,
              c.id, c.title, c.price, c.discount_price, c.cover_image_url,
              c.level, c.total_lessons, c.total_duration,
              sub.name AS subject_name, sub.color AS subject_color,
              u.name AS teacher_name
       FROM cart_items ci
       JOIN courses c ON c.id = ci.course_id
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN teachers t ON t.id = c.teacher_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE ci.user_id = $1
       ORDER BY ci.created_at DESC`,
      [user.id],
    );

    const itemsOut = items.map((r) => {
      const finalPrice = r.discount_price !== null && r.discount_price < Number(r.price)
        ? Number(r.discount_price)
        : Number(r.price);
      return {
        cartItemId: r.cart_item_id,
        addedAt: r.added_at,
        courseId: r.id,
        title: r.title,
        price: Number(r.price),
        discountPrice: r.discount_price === null ? null : Number(r.discount_price),
        finalPrice,
        coverImageUrl: r.cover_image_url,
        level: r.level,
        totalLessons: Number(r.total_lessons ?? 0),
        subjectName: r.subject_name,
        subjectColor: r.subject_color,
        teacherName: r.teacher_name,
      };
    });

    const total = itemsOut.reduce((sum, i) => sum + i.finalPrice, 0);

    return NextResponse.json({ items: itemsOut, total, count: itemsOut.length });
  } catch (err) {
    console.error("Cart GET error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "سجّل الدخول أولاً لإضافة الكورس للسلة" }, { status: 401 });
    if (user.role !== "STUDENT") {
      return NextResponse.json({ error: "السلة متاحة للطلاب فقط" }, { status: 403 });
    }

    const body = await request.json();
    const courseId = typeof body?.courseId === "string" ? body.courseId : "";
    if (!courseId) return NextResponse.json({ error: "معرف الكورس مطلوب" }, { status: 400 });

    const course = await queryOne<{ id: string; title: string; is_published: boolean }>(
      "SELECT id, title, is_published FROM courses WHERE id = $1",
      [courseId],
    );
    if (!course || !course.is_published) {
      return NextResponse.json({ error: "الكورس غير متاح حالياً" }, { status: 404 });
    }

    const student = await getStudentForUser(user.id);

    // لا يمكن إضافة كورس مسجل فيه فعلاً
    if (student) {
      const enrolled = await queryOne(
        `SELECT e.id FROM enrollments e
         JOIN students st ON st.id = e.student_id
         WHERE st.user_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
        [user.id, courseId],
      );
      if (enrolled) {
        return NextResponse.json({ error: "أنت مسجل في هذا الكورس بالفعل" }, { status: 409 });
      }
    }

    // موجود في السلة مسبقاً؟
    const existing = await queryOne(
      "SELECT id FROM cart_items WHERE user_id = $1 AND course_id = $2",
      [user.id, courseId],
    );
    if (existing) {
      return NextResponse.json({ success: true, alreadyInCart: true });
    }

    await insertOne("cart_items", { user_id: user.id, course_id: courseId });

    const count = await queryOne<{ count: string }>(
      "SELECT COUNT(*) AS count FROM cart_items WHERE user_id = $1",
      [user.id],
    );

    return NextResponse.json({
      success: true,
      count: Number(count?.count ?? 0),
      message: "تمت الإضافة إلى السلة",
    }, { status: 201 });
  } catch (err) {
    console.error("Cart POST error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const courseId = new URL(request.url).searchParams.get("courseId");
    if (courseId) {
      await queryOne("DELETE FROM cart_items WHERE user_id = $1 AND course_id = $2", [user.id, courseId]);
    } else {
      await queryOne("DELETE FROM cart_items WHERE user_id = $1", [user.id]);
    }

    const count = await queryOne<{ count: string }>(
      "SELECT COUNT(*) AS count FROM cart_items WHERE user_id = $1",
      [user.id],
    );
    return NextResponse.json({ success: true, count: Number(count?.count ?? 0) });
  } catch (err) {
    console.error("Cart DELETE error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
