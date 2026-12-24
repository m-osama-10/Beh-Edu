/**
 * GET /api/payment-config — تعليمات الدفع الفعلية المضبوطة من الأدمن (عام)
 * تعرض في صفحة السلة عند إتمام الشراء.
 */
import { NextResponse } from "next/server";
import { queryOne } from "@/lib/db-direct";

export async function GET() {
  try {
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
    console.error("Payment config error:", err);
    return NextResponse.json({ vodafone: "", instapay: "", notes: "" });
  }
}
