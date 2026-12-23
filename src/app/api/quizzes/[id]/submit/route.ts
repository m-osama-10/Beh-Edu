/**
 * POST /api/quizzes/[id]/submit
 *
 * Grades a quiz attempt server-side (never trusting the client).
 * Body: { answers: { [questionId]: answerId } }
 * Response: { score, total, percentage, passed, results[] }
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne, queryMany } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: quizId } = await params;
    const user = await getSessionUser(request);
    if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

    const quiz = await queryOne<{
      id: string;
      passing_score: number;
      course_id: string;
      teacher_id: string;
    }>(
      `SELECT q.id, q.passing_score,
              c.id AS course_id, c.teacher_id
       FROM quizzes q
       JOIN lessons l ON l.id = q.lesson_id
       JOIN sections s ON s.id = l.section_id
       JOIN courses c ON c.id = s.course_id
       WHERE q.id = $1`,
      [quizId],
    );
    if (!quiz) {
      return NextResponse.json({ error: "الاختبار غير موجود" }, { status: 404 });
    }

    if (user.role === "STUDENT") {
      const isEnrolled = await queryOne(
        `SELECT e.id FROM enrollments e
         JOIN students st ON st.id = e.student_id
         WHERE st.user_id = $1 AND e.course_id = $2 AND e.is_active = TRUE`,
        [user.id, quiz.course_id],
      );
      if (!isEnrolled) {
        return NextResponse.json({ error: "غير مسجل في هذا الكورس" }, { status: 403 });
      }
    } else if (user.role === "TEACHER") {
      const teacher = await getTeacherForUser(user.id);
      if (!teacher || teacher.id !== quiz.teacher_id) {
        return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
      }
    }

    const body = await request.json();
    const submitted: Record<string, string> = body.answers ?? {};

    const questions = await queryMany<{ id: string; points: number | null }>(
      "SELECT id, points FROM questions WHERE quiz_id = $1",
      [quizId],
    );
    if (questions.length === 0) {
      return NextResponse.json({ error: "لا توجد أسئلة في هذا الاختبار" }, { status: 400 });
    }

    // Fetch all correct answers for this quiz in one query
    const correctRows = await queryMany<{ question_id: string; answer_id: string }>(
      `SELECT a.question_id, a.id AS answer_id
       FROM answers a
       JOIN questions q ON q.id = a.question_id
       WHERE q.quiz_id = $1 AND a.is_correct = TRUE`,
      [quizId],
    );
    const correctByQuestion = new Map<string, string[]>();
    for (const row of correctRows) {
      const list = correctByQuestion.get(row.question_id) ?? [];
      list.push(row.answer_id);
      correctByQuestion.set(row.question_id, list);
    }

    const results: Array<{ questionId: string; correct: boolean; correctAnswerId: string | null }> = [];
    let earned = 0;
    let total = 0;

    for (const question of questions) {
      const points = question.points ?? 1;
      total += points;
      const correctIds = correctByQuestion.get(question.id) ?? [];
      const chosen = submitted[question.id];
      const isCorrect = !!chosen && correctIds.includes(chosen);
      if (isCorrect) earned += points;
      results.push({
        questionId: question.id,
        correct: isCorrect,
        correctAnswerId: correctIds[0] ?? null,
      });
    }

    const percentage = total > 0 ? Math.round((earned / total) * 100) : 0;
    const passingScore = quiz.passing_score ?? 50;

    return NextResponse.json({
      score: earned,
      total,
      percentage,
      passed: percentage >= passingScore,
      passingScore,
      results,
    });
  } catch (err) {
    console.error("Quiz submit error:", err);
    return NextResponse.json({ error: "حدث خطأ في التصحيح" }, { status: 500 });
  }
}
