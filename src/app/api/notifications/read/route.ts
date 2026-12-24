/**
 * POST /api/notifications/read
 * { id?: string, all?: boolean }
 * تعليم إشعار واحد كمقروء أو كل الإشعارات.
 */
import { NextRequest, NextResponse } from "next/server";
import { query, queryMany } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const { id, all } = body ?? {};

    if (all) {
      await query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE", [user.id]);
    } else if (id) {
      await query("UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2", [id, user.id]);
    } else {
      return NextResponse.json({ error: "حدد id أو all" }, { status: 400 });
    }

    const unread = await queryMany(
      "SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE",
      [user.id],
    );
    return NextResponse.json({ success: true, unreadCount: unread[0]?.count ?? 0 });
  } catch (err) {
    console.error("Mark read error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
