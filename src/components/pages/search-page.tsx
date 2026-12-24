"use client";

/**
 * صفحة البحث الفعلية — نتائج حقيقية من قاعدة البيانات:
 * - الكورسات المنشورة عبر /api/courses/list?q=
 * - المدرسون المعتمدون عبر /api/teachers?q=
 */
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CourseCard } from "@/components/shared/course-card";
import { EmptyState } from "@/components/shared/empty-state";
import { adaptDbCourse } from "@/lib/course-adapter";
import { useRouterStore } from "@/store/router-store";
import { useEffect, useMemo, useState } from "react";
import { Search, SearchX, Users, Loader2 } from "lucide-react";
import { TeacherCard } from "@/components/shared/teacher-card";
import type { Course, Teacher } from "@/types";

interface TeacherRow {
  id: string;
  name: string;
  title: string | null;
  bio: string | null;
  specialization: string | null;
  yearsExperience: number | null;
  education: string | null;
  rating: number | null;
  totalStudents: number | null;
  totalCourses: number | null;
  avatarUrl: string | null;
}

export function SearchPage() {
  const route = useRouterStore((s) => s.route);
  const navigate = useRouterStore((s) => s.navigate);
  const [query, setQuery] = useState(route.params?.q ?? "");
  const [courses, setCourses] = useState<Course[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  // بحث فعلي من قاعدة البيانات مع debounce بسيط
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setCourses([]);
      setTeachers([]);
      setSearched(false);
      return;
    }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const [coursesRes, teachersRes] = await Promise.all([
          fetch(`/api/courses/list?q=${encodeURIComponent(q)}&limit=24`).then((r) => r.json()).catch(() => null),
          fetch(`/api/teachers?q=${encodeURIComponent(q)}&limit=24`).then((r) => r.json()).catch(() => null),
        ]);
        setCourses((coursesRes?.courses ?? []).map((c: Record<string, unknown>) => adaptDbCourse(c)));
        setTeachers(
          (teachersRes?.teachers ?? []).map(
            (t: TeacherRow): Teacher => ({
              id: String(t.id),
              userId: "",
              email: "",
              name: String(t.name ?? "مدرس"),
              title: String(t.title ?? "مدرس"),
              bio: String(t.bio ?? ""),
              specialization: String(t.specialization ?? ""),
              yearsExperience: Number(t.yearsExperience ?? 0),
              education: String(t.education ?? ""),
              verified: true,
              approved: true,
              rating: Number(t.rating ?? 0),
              totalStudents: Number(t.totalStudents ?? 0),
              totalCourses: Number(t.totalCourses ?? 0),
              totalRevenue: 0,
              avatarUrl: (t.avatarUrl as string) ?? undefined,
            }),
          ),
        );
        setSearched(true);
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  const noResults = searched && !loading && courses.length === 0 && teachers.length === 0;

  return (
    <div className="container mx-auto max-w-7xl px-4 md:px-6 py-6 md:py-10">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-extrabold text-foreground font-display mb-3">
          البحث
        </h1>
        <div className="relative max-w-xl">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن كورس، مادة، أو مدرس..."
            className="ps-3 pe-9 h-12"
            autoFocus
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : !query.trim() ? (
        <EmptyState
          icon={Search}
          title="ابدأ البحث"
          description="اكتب كلمة بحث في الحقل أعلاه للعثور على الكورسات والمدرسين."
        />
      ) : noResults ? (
        <EmptyState
          icon={SearchX}
          title={`لا توجد نتائج لـ "${query}"`}
          description="جرب كلمات بحث أخرى أو تصفّح كل الكورسات."
          actionLabel="تصفّح الكورسات"
          onAction={() => navigate("courses")}
        />
      ) : (
        <div className="space-y-8">
          {courses.length > 0 && (
            <div>
              <h2 className="font-bold text-lg text-foreground mb-4">
                الكورسات ({courses.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {courses.map((c) => (
                  <CourseCard key={c.id} course={c} />
                ))}
              </div>
            </div>
          )}

          {teachers.length > 0 && (
            <div>
              <h2 className="font-bold text-lg text-foreground mb-4 flex items-center gap-2">
                <Users className="size-5 text-primary" />
                المدرسون ({teachers.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {teachers.map((t) => (
                  <TeacherCard key={t.id} teacher={t} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
