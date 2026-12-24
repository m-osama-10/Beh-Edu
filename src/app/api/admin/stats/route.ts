/**
 * GET /api/admin/stats
 *
 * لوحة الأدمن — كل الأرقام محسوبة فعلياً من قاعدة البيانات:
 * مستخدمون، مدرسون، كورسات، مدفوعات فعلية، تسجيلات لكل مادة، آخر المستخدمين.
 * ADMIN فقط.
 */
import { NextResponse } from "next/server";
import { queryMany, queryOne } from "@/lib/db-direct";
import { getSessionUser } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "متاح للإدارة فقط" }, { status: 403 });
    }

    const overview = await queryOne<{
      total_users: string;
      students: string;
      teachers: string;
      pending_teachers: string;
      courses: string;
      published_courses: string;
      pending_courses: string;
      enrollments: string;
      revenue: string | null;
      payments_count: string;
      reviews_count: string;
      certificates: string;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM users) AS total_users,
         (SELECT COUNT(*) FROM users WHERE role = 'STUDENT') AS students,
         (SELECT COUNT(*) FROM users WHERE role = 'TEACHER') AS teachers,
         (SELECT COUNT(*) FROM teachers WHERE approved = FALSE) AS pending_teachers,
         (SELECT COUNT(*) FROM courses) AS courses,
         (SELECT COUNT(*) FROM courses WHERE is_published = TRUE) AS published_courses,
         (SELECT COUNT(*) FROM courses WHERE is_published = FALSE) AS pending_courses,
         (SELECT COUNT(*) FROM enrollments WHERE is_active = TRUE) AS enrollments,
         (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status = 'COMPLETED') AS revenue,
         (SELECT COUNT(*) FROM payments) AS payments_count,
         (SELECT COUNT(*) FROM reviews) AS reviews_count,
         (SELECT COUNT(*) FROM certificates) AS certificates`,
    );

    const enrollmentBySubject = await queryMany(
      `SELECT s.name,
              COALESCE(COUNT(e.id), 0) AS enrollments,
              COALESCE((SELECT COUNT(*) FROM courses c WHERE c.subject_id = s.id AND c.is_published = TRUE), 0) AS courses
       FROM subjects s
       LEFT JOIN courses c ON c.subject_id = s.id
       LEFT JOIN enrollments e ON e.course_id = c.id AND e.is_active = TRUE
       GROUP BY s.id, s.name
       ORDER BY enrollments DESC`,
    );

    const recentUsers = await queryMany(
      `SELECT u.id, u.name, u.email, u.role, u.status, u.avatar_url, u.created_at,
              t.approved AS teacher_approved
       FROM users u
       LEFT JOIN teachers t ON t.user_id = u.id
       ORDER BY u.created_at DESC
       LIMIT 50`,
    );

    const teachers = await queryMany(
      `SELECT t.id, t.specialization, t.approved, t.verified, t.rating,
              COALESCE((SELECT COUNT(*) FROM courses c WHERE c.teacher_id = t.id AND c.is_published = TRUE), 0) AS total_courses,
              COALESCE((SELECT COALESCE(SUM(c.student_count), 0) FROM courses c WHERE c.teacher_id = t.id AND c.is_published = TRUE), 0) AS total_students,
              COALESCE((SELECT COALESCE(SUM(p.amount), 0) FROM payments p
                        JOIN enrollments e ON e.id = p.enrollment_id
                        JOIN courses c2 ON c2.id = e.course_id
                        WHERE c2.teacher_id = t.id AND p.status = 'COMPLETED'), 0) AS total_revenue,
              u.name, u.email, u.avatar_url, u.status AS user_status
       FROM teachers t
       JOIN users u ON u.id = t.user_id
       ORDER BY t.created_at DESC`,
    );

    const courses = await queryMany(
      `SELECT c.id, c.title, c.price, c.is_published, c.is_featured, c.student_count,
              c.rating, c.rating_count, c.created_at,
              s.name AS subject_name, u.name AS teacher_name
       FROM courses c
       JOIN subjects s ON s.id = c.subject_id
       JOIN teachers t ON t.id = c.teacher_id
       JOIN users u ON u.id = t.user_id
       ORDER BY c.created_at DESC`,
    );

    const monthlyUsers = await queryMany(
      `SELECT TO_CHAR(date_trunc('month', created_at), 'YYYY-MM') AS month,
              COUNT(*) AS count
       FROM users
       WHERE created_at >= NOW() - INTERVAL '12 months'
       GROUP BY 1 ORDER BY 1`,
    );

    const recentPayments = await queryMany(
      `SELECT p.id, p.amount, p.currency, p.method, p.status, p.created_at,
              u.name AS user_name, c.title AS course_title
       FROM payments p
       LEFT JOIN users u ON u.id = p.user_id
       LEFT JOIN enrollments e ON e.id = p.enrollment_id
       LEFT JOIN courses c ON c.id = e.course_id
       ORDER BY p.created_at DESC
       LIMIT 50`,
    );

    return NextResponse.json({
      overview: {
        totalUsers: Number(overview?.total_users ?? 0),
        students: Number(overview?.students ?? 0),
        teachers: Number(overview?.teachers ?? 0),
        pendingTeachers: Number(overview?.pending_teachers ?? 0),
        courses: Number(overview?.courses ?? 0),
        publishedCourses: Number(overview?.published_courses ?? 0),
        pendingCourses: Number(overview?.pending_courses ?? 0),
        enrollments: Number(overview?.enrollments ?? 0),
        revenue: Number(overview?.revenue ?? 0),
        paymentsCount: Number(overview?.payments_count ?? 0),
        reviewsCount: Number(overview?.reviews_count ?? 0),
        certificates: Number(overview?.certificates ?? 0),
      },
      enrollmentBySubject: enrollmentBySubject.map((r) => ({
        name: r.name,
        enrollments: Number(r.enrollments),
        courses: Number(r.courses),
      })),
      monthlyUsers: monthlyUsers.map((r) => ({ month: r.month, count: Number(r.count) })),
      recentUsers: recentUsers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        avatarUrl: u.avatar_url,
        createdAt: u.created_at,
        teacherApproved: u.teacher_approved,
      })),
      teachers: teachers.map((t) => ({
        id: t.id,
        name: t.name,
        email: t.email,
        specialization: t.specialization,
        approved: t.approved,
        verified: t.verified,
        rating: Number(t.rating) || 0,
        totalCourses: Number(t.total_courses),
        totalStudents: Number(t.total_students),
        totalRevenue: Number(t.total_revenue),
        avatarUrl: t.avatar_url,
        userStatus: t.user_status,
      })),
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        price: Number(c.price),
        isPublished: c.is_published,
        isFeatured: c.is_featured,
        studentCount: c.student_count,
        rating: Number(c.rating) || 0,
        ratingCount: c.rating_count,
        subjectName: c.subject_name,
        teacherName: c.teacher_name,
        createdAt: c.created_at,
      })),
      recentPayments: recentPayments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        currency: p.currency,
        method: p.method,
        status: p.status,
        createdAt: p.created_at,
        userName: p.user_name ?? "—",
        courseTitle: p.course_title ?? "—",
      })),
    });
  } catch (err) {
    console.error("Admin stats error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
