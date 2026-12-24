/**
 * GET /api/notifications        — إشعارات المستخدم الفعلية
 * DELETE /api/notifications?id= — حذف إشعار
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany, deleteRows } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const rows = await queryMany(
      `SELECT id, title, message, type, is_read, link, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [user.id],
    );

    const notifications = rows.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      isRead: n.is_read,
      link: n.link ?? undefined,
      createdAt: n.created_at,
    }));

    return NextResponse.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
    });
  } catch (err) {
    console.error("Notifications error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "معرّف الإشعار مطلوب" }, { status: 400 });

    const deleted = await deleteRows("notifications", "id = $1 AND user_id = $2", [id, user.id]);
    return NextResponse.json({ success: true, deleted });
  } catch (err) {
    console.error("Delete notification error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
