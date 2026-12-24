"use client";

import { useEffect, useState } from "react";
import { useRouterStore } from "@/store/router-store";
import { useAuthStore } from "@/store/auth-store";
import { CourseCard } from "@/components/shared/course-card";
import { EmptyState } from "@/components/shared/empty-state";
import { adaptDbCourse } from "@/lib/course-adapter";
import { Heart, Loader2 } from "lucide-react";
import type { Course } from "@/types";

export function FavoritesPage() {
  const navigate = useRouterStore((s) => s.navigate);
  const { user, isHydrated } = useAuthStore();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      navigate("login");
      return;
    }
    fetch("/api/favorites", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        setCourses((data.courses ?? []).map(adaptDbCourse));
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [isHydrated, user, navigate]);

  // المفضلة تتغير عند الحذف من الكروت — نعيد الجلب عند تحديث المخزن
  const favoriteCourses = courses.filter((c) => c.id);

  return (
    <div className="container mx-auto px-4 py-6 md:py-8">
      <div className="mb-6">
        <h1 className="mb-2 text-2xl font-bold text-foreground sm:text-3xl">
          المفضلة ({favoriteCourses.length})
        </h1>
        <p className="text-sm text-muted-foreground">الكورسات التي أضفتها إلى قائمتك المفضلة</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : favoriteCourses.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="قائمة المفضلة فارغة"
          description="تصفح الكورسات المتاحة وأضف ما يعجبك إلى المفضلة للوصول السريع إليه في أي وقت. ستجد هنا كل الكورسات التي قمت بحفظها."
          actionLabel="تصفح الكورسات"
          onAction={() => navigate("courses")}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {favoriteCourses.map((course) => (
            <CourseCard key={course.id} course={course} />
          ))}
        </div>
      )}
    </div>
  );
}
