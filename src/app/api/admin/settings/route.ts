/**
 * GET   /api/admin/settings — إعدادات المنصة (الأدمن)
 * PATCH /api/admin/settings — حفظ إعدادات الدفع الفعلية:
 *         { vodafone?: string, instapay?: string, notes?: string }
 * تخزين فعلي في جدول platform_settings (key/value).
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

const KEYS = {
  vodafone: "payment_vodafone",
  instapay: "payment_instapay",
  notes: "payment_notes",
} as const;

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "متاح للأدمن فقط" }, { status: 403 });
    }

    const rows = await queryOne(
      `SELECT
         (SELECT value FROM platform_settings WHERE key = 'payment_vodafone') AS vodafone,
         (SELECT value FROM platform_settings WHERE key = 'payment_instapay') AS instapay,
         (SELECT value FROM platform_settings WHERE key = 'payment_notes') AS notes`,
    );

    return NextResponse.json({
      vodafone: rows?.vodafone ?? "",
      instapay: rows?.instapay ?? "",
      notes: rows?.notes ?? "",
    });
  } catch (err) {
    console.error("Admin settings GET error:", err);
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
    const vodafone = typeof body?.vodafone === "string" ? body.vodafone.trim().slice(0, 100) : null;
    const instapay = typeof body?.instapay === "string" ? body.instapay.trim().slice(0, 100) : null;
    const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 1000) : null;

    for (const [value, key] of [
      [vodafone, KEYS.vodafone],
      [instapay, KEYS.instapay],
      [notes, KEYS.notes],
    ] as const) {
      if (value !== null) {
        await queryOne(
          `INSERT INTO platform_settings (key, value, updated_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = NOW()`,
          [key, value],
        );
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin settings PATCH error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
