/**
 * GET    /api/courses/[id]
 * PATCH  /api/courses/[id]
 * DELETE /api/courses/[id]
 *
 * Get / update / delete a single course (with sections + lessons +
 * videos + attachments + quizzes). PATCH/DELETE require teacher
 * ownership or admin.
 */
import { NextRequest, NextResponse } from "next/server";
import { queryOne, queryMany, updateOne, deleteRows } from "@/lib/db-direct";
import { getSessionUser, getTeacherForUser } from "@/lib/session";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const course = await queryOne<Record<string, unknown>>(
      `SELECT c.*,
              json_build_object('id', sub.id, 'name', sub.name, 'name_en', sub.name_en, 'icon', sub.icon, 'color', sub.color) AS subject,
              json_build_object('id', gr.id, 'name', gr.name, 'name_en', gr.name_en, 'level', gr.level) AS grade,
              CASE WHEN t.id IS NULL THEN NULL ELSE json_build_object(
                'id', t.id, 'title', t.title, 'bio', t.bio, 'specialization', t.specialization,
                'rating', t.rating, 'total_students', t.total_students,
                'name', u.name, 'avatarUrl', u.avatar_url
              ) END AS teacher
       FROM courses c
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN grades gr ON gr.id = c.grade_id
       LEFT JOIN teachers t ON t.id = c.teacher_id
       LEFT JOIN users u ON u.id = t.user_id
       WHERE c.id = $1`,
      [id],
    );
    if (!course) {
      return NextResponse.json({ error: "الكورس غير موجود" }, { status: 404 });
    }

    // Determine viewer role to decide whether to expose quiz correct answers
    const viewer = await getSessionUser(request);
    const isStaff =
      !!viewer &&
      (viewer.role === "ADMIN" ||
        (viewer.role === "TEACHER"
          ? ((await getTeacherForUser(viewer.id))?.id === course.teacher_id)
          : false));

    const sections = await queryMany<Record<string, unknown>>(
      "SELECT * FROM sections WHERE course_id = $1 ORDER BY sort_order ASC",
      [id],
    );

    const sectionsWithLessons = await Promise.all(
      sections.map(async (section) => {
        const lessons = await queryMany<Record<string, unknown>>(
          "SELECT * FROM lessons WHERE section_id = $1 ORDER BY sort_order ASC",
          [section.id as string],
        );
        const lessonsWithContent = await Promise.all(
          lessons.map(async (lesson) => {
            const lessonId = lesson.id as string;
            const [videos, attachments, quizzes] = await Promise.all([
              queryMany("SELECT * FROM videos WHERE lesson_id = $1", [lessonId]),
              queryMany(
                "SELECT id, lesson_id, file_name, file_url, file_type, file_size, is_downloadable, created_at FROM lesson_attachments WHERE lesson_id = $1",
                [lessonId],
              ),
              queryMany("SELECT * FROM quizzes WHERE lesson_id = $1", [lessonId]),
            ]);
            const quizzesWithQuestions = await Promise.all(
              (quizzes as Record<string, unknown>[]).map(async (quiz) => {
                const questions = await queryMany<Record<string, unknown>>(
                  "SELECT * FROM questions WHERE quiz_id = $1 ORDER BY sort_order ASC",
                  [quiz.id as string],
                );
                const questionsWithAnswers = await Promise.all(
                  questions.map(async (question) => {
                    const answers = await queryMany(
                      "SELECT id, question_id, text, is_correct FROM answers WHERE question_id = $1 ORDER BY sort_order ASC",
                      [question.id as string],
                    );
                    if (!isStaff) {
                      // Never leak correct answers to students
                      return {
                        ...question,
                        answers: (answers as Record<string, unknown>[]).map(
                          ({ is_correct, ...rest }) => rest,
                        ),
                      };
                    }
                    return { ...question, answers };
                  }),
                );
                // Strip passing internals students shouldn't need
                return { ...quiz, questions: questionsWithAnswers };
              }),
            );
            return { ...lesson, videos, attachments, quizzes: quizzesWithQuestions };
          }),
        );
        return { ...section, lessons: lessonsWithContent };
      }),
    );

    return NextResponse.json({
      course: { ...course, sections: sectionsWithLessons },
    });
  } catch (err) {
    console.error("Get course error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

const ALLOWED_FIELDS = [
  "title", "description", "cover_image_url", "price", "discount_price",
  "discount_until", "level", "academic_year", "language", "is_published",
  "is_featured", "grade_id", "subject_id",
] as const;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const course = await queryOne<{ teacher_id: string }>(
      "SELECT teacher_id FROM courses WHERE id = $1",
      [id],
    );
    if (!course) {
      return NextResponse.json({ error: "الكورس غير موجود" }, { status: 404 });
    }
    if (user.role !== "ADMIN") {
      const teacher = await getTeacherForUser(user.id);
      if (!teacher || teacher.id !== course.teacher_id) {
        return NextResponse.json({ error: "غير مصرح لتعديل هذا الكورس" }, { status: 403 });
      }
    }

    const body = await request.json();
    const updates: Record<string, unknown> = {};
    for (const key of ALLOWED_FIELDS) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    if (updates.price !== undefined) updates.price = parseFloat(String(updates.price));
    if (updates.discount_price !== undefined && updates.discount_price !== null) {
      updates.discount_price = parseFloat(String(updates.discount_price));
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "لا توجد حقول للتحديث" }, { status: 400 });
    }

    const updated = await updateOne("courses", updates, "id = $1", [id]);
    return NextResponse.json({ course: updated });
  } catch (err) {
    console.error("Update course error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const course = await queryOne<{ teacher_id: string }>(
      "SELECT teacher_id FROM courses WHERE id = $1",
      [id],
    );
    if (!course) {
      return NextResponse.json({ error: "الكورس غير موجود" }, { status: 404 });
    }
    if (user.role !== "ADMIN") {
      const teacher = await getTeacherForUser(user.id);
      if (!teacher || teacher.id !== course.teacher_id) {
        return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
      }
    }

    await deleteRows("courses", "id = $1", [id]);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete course error:", err);
    return NextResponse.json({ error: "حدث خطأ" }, { status: 500 });
  }
}
