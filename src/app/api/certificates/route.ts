/**
 * GET /api/certificates
 *
 * شهادات الطالب الفعلية من قاعدة البيانات (تُمنح عند إتمام كورس).
 */
import { NextRequest, NextResponse } from "next/server";
import { queryMany } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const rows = await queryMany(
      `SELECT cert.id, cert.certificate_number, cert.final_score, cert.issued_at,
              c.title AS course_title, c.slug AS course_slug,
              tu.name AS teacher_name, u.name AS student_name
       FROM certificates cert
       JOIN courses c ON c.id = cert.course_id
       JOIN teachers t ON t.id = c.teacher_id
       JOIN users tu ON tu.id = t.user_id
       JOIN users u ON u.id = cert.user_id
       WHERE cert.user_id = $1
       ORDER BY cert.issued_at DESC`,
      [user.id],
    );

    return NextResponse.json({
      certificates: rows.map((r) => ({
        id: r.id,
        certificateNumber: r.certificate_number,
        finalScore: Number(r.final_score),
        issuedAt: r.issued_at,
        courseTitle: r.course_title,
        courseSlug: r.course_slug,
        teacherName: r.teacher_name,
        studentName: r.student_name,
      })),
    });
  } catch (err) {
    console.error("Certificates error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
