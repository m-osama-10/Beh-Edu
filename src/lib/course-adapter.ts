/**
 * Course adapter — converts raw snake_case DB rows returned by the API
 * into the camelCase Course/Section/Lesson types the UI components use.
 */
import type {
  Course,
  Section,
  Lesson,
  LessonAttachment,
  Video,
  Quiz,
  Question,
  CourseLevel,
  VideoStatus,
} from "@/types";

type Row = Record<string, unknown>;

function str(v: unknown, fallback = ""): string {
  return v === null || v === undefined ? fallback : String(v);
}
function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function adaptDbCourse(raw: Row): Course {
  const sections = adaptDbSections((raw.sections as Row[] | null) ?? []);

  const subject = (raw.subject as Row | null) ?? {};
  const grade = (raw.grade as Row | null) ?? undefined;
  const teacher = (raw.teacher as Row | null) ?? {};

  return {
    id: str(raw.id),
    teacherId: str(raw.teacher_id),
    teacher: {
      id: str(teacher.id, str(raw.teacher_id)),
      userId: str(teacher.user_id),
      name: str(teacher.name, "مدرس"),
      title: str(teacher.title, "مدرس"),
      bio: str(teacher.bio),
      specialization: str(teacher.specialization),
      rating: num(teacher.rating),
      totalStudents: num(teacher.total_students),
      avatarUrl: str(teacher.avatarUrl, str(teacher.avatar_url)) || undefined,
    } as Course["teacher"],
    subjectId: str(raw.subject_id, str(subject.id)),
    subject: {
      id: str(subject.id),
      name: str(subject.name, "مادة"),
      nameEn: str(subject.name_en),
      icon: str(subject.icon, "book"),
      color: str(subject.color, "#1A5F7A"),
    } as Course["subject"],
    gradeId: str(raw.grade_id, str(grade?.id)) || undefined,
    grade: grade
      ? ({
          id: str(grade.id),
          name: str(grade.name),
          nameEn: str(grade.name_en),
          level: str(grade.level),
          sortOrder: num(grade.level),
        } as unknown as Course["grade"])
      : undefined,
    title: str(raw.title),
    slug: str(raw.slug, str(raw.id)),
    description: str(raw.description),
    coverImageUrl: str(raw.cover_image_url) || "/logo.png",
    previewVideoUrl: str(raw.preview_video_url) || undefined,
    price: num(raw.price),
    discountPrice: raw.discount_price === null || raw.discount_price === undefined ? undefined : num(raw.discount_price),
    discountUntil: str(raw.discount_until) || undefined,
    level: (str(raw.level, "BEGINNER") as CourseLevel) ?? "BEGINNER",
    academicYear: str(raw.academic_year, "2025/2026"),
    language: str(raw.language, "العربية"),
    isPublished: raw.is_published !== false,
    isFeatured: !!raw.is_featured,
    views: num(raw.views),
    rating: num(raw.rating),
    ratingCount: num(raw.rating_count),
    studentCount: num(raw.student_count),
    totalLessons: num(raw.total_lessons) || sections.reduce((s, sec) => s + sec.lessons.length, 0),
    totalDuration: num(raw.total_duration) || sections.reduce((s, sec) => s + sec.lessons.reduce((t, l) => t + l.duration, 0), 0),
    sections,
    createdAt: str(raw.created_at, new Date().toISOString()),
  };
}

export function adaptDbSections(rows: Row[]): Section[] {
  return rows.map((section) => ({
    id: str(section.id),
    courseId: str(section.course_id),
    title: str(section.title),
    description: str(section.description) || undefined,
    sortOrder: num(section.sort_order),
    lessons: adaptDbLessons((section.lessons as Row[] | null) ?? []),
  }));
}

export function adaptDbLessons(rows: Row[]): Lesson[] {
  return rows.map((lesson) => {
    const videos = (lesson.videos as Row[] | null) ?? [];
    const firstVideo = videos[0];
    return {
      id: str(lesson.id),
      sectionId: str(lesson.section_id),
      title: str(lesson.title),
      description: str(lesson.description) || undefined,
      sortOrder: num(lesson.sort_order),
      duration: num(lesson.duration),
      isPreview: !!lesson.is_preview,
      isPublished: lesson.is_published !== false,
      video: firstVideo
        ? ({
            id: str(firstVideo.id),
            lessonId: str(firstVideo.lesson_id),
            originalUrl: str(firstVideo.original_url) || undefined,
            r2Key: str(firstVideo.r2_key) || undefined,
            hlsPlaylistUrl: str(firstVideo.hls_playlist_url) || "",
            status: (str(firstVideo.status, "UPLOADED") as VideoStatus) ?? "UPLOADED",
            thumbnailUrl: str(firstVideo.thumbnail_url) || undefined,
          } as Video)
        : undefined,
      attachments: ((lesson.attachments as Row[] | null) ?? []).map(
        (att): LessonAttachment => ({
          id: str(att.id),
          lessonId: str(att.lesson_id),
          fileName: str(att.file_name),
          fileUrl: str(att.file_url),
          fileType: str(att.file_type),
          fileSize: num(att.file_size),
          isDownloadable: att.is_downloadable !== false,
        }),
      ),
      quizzes: ((lesson.quizzes as Row[] | null) ?? []).map(
        (q): Quiz => ({
          id: str(q.id),
          lessonId: str(q.lesson_id),
          title: str(q.title),
          description: str(q.description) || undefined,
          passingScore: num(q.passing_score, 60),
          timeLimit: q.time_limit === null || q.time_limit === undefined ? undefined : num(q.time_limit),
          questions: ((q.questions as Row[] | null) ?? []).map(
            (qn): Question => ({
              id: str(qn.id),
              quizId: str(qn.quiz_id),
              text: str(qn.text),
              type: (str(qn.type, "SINGLE_CHOICE") as Question["type"]) ?? "SINGLE_CHOICE",
              points: num(qn.points, 1),
              explanation: str(qn.explanation) || undefined,
              answers: ((qn.answers as Row[] | null) ?? []).map((a) => ({
                id: str(a.id),
                questionId: str(a.question_id),
                text: str(a.text),
                isCorrect: a.is_correct === true,
              })),
            }),
          ),
        }),
      ),
    };
  });
}
