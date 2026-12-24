/**
 * GET /api/reviews/latest
 *
 * أحدث التقييمات الفعلية من الطلاب على المنصة (لعرضها في الهبوط بدل
 * الشهادات الوهمية) — مراجعات حقيقية فقط مع اسم الطالب والكورس.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get("limit") ?? "6", 10) || 6, 12);

    const rows = await queryMany(
      `SELECT r.id, r.rating, r.comment, r.created_at,
              u.name AS user_name, u.avatar_url,
              c.title AS course_title
       FROM reviews r
       JOIN users u ON u.id = r.user_id
       JOIN courses c ON c.id = r.course_id
       ORDER BY r.created_at DESC
       LIMIT $1`,
      [limit],
    );

    return NextResponse.json({
      reviews: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment ?? "",
        createdAt: r.created_at,
        userName: r.user_name,
        userAvatar: r.avatar_url,
        courseTitle: r.course_title,
      })),
    });
  } catch (err) {
    console.error("Latest reviews error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
