"use client";

import { useEffect, useState } from "react";
import { useRouterStore } from "@/store/router-store";
import { CourseCard } from "@/components/shared/course-card";
import { SubjectCard } from "@/components/shared/subject-card";
import { TeacherCard } from "@/components/shared/teacher-card";
import { SectionHeading } from "@/components/shared/section-heading";
import { DataSaverBadge } from "@/components/shared/data-saver-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  PlayCircle,
  ShieldCheck,
  Leaf,
  Award,
  Users,
  BookOpen,
  Star,
  ArrowLeft,
  Wifi,
  Smartphone,
  GraduationCap,
  TrendingUp,
  Heart,
  Sparkles,
  CheckCircle2,
  Quote,
} from "lucide-react";
import { formatNumber } from "@/data/formatters";
import { useCatalog } from "@/hooks/use-catalog";
import { adaptDbCourse } from "@/lib/course-adapter";
import { listPublicCourses } from "@/lib/teacher-api";
import { CourseCardSkeleton } from "@/components/shared/empty-state";
import type { Course, Teacher, Subject } from "@/types";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "فيديوهات محمية بالكامل",
    description:
      "نستخدم تقنية تشفير HLS ومواقع موقعة مؤقتة لمنع تحميل أو مشاركة الفيديوهات. كل طالب يشاهد بعلامة مائية باسمه.",
    color: "#1A5F7A",
  },
  {
    icon: Leaf,
    title: "توفير الباقة",
    description:
      "وضع توفير الباقة يجبر الجودة على 480p لتقليل استهلاك الإنترنت بنسبة تصل إلى 60%. مناسب لباقات الإنترنت المحدودة في مصر.",
    color: "#10B981",
  },
  {
    icon: Award,
    title: "شهادات إتمام",
    description:
      "احصل على شهادة إتمام لكل كورس تكمله بنجاح. الشهادات قابلة للتحميل ومشاركتها مع المؤسسات التعليمية وأولياء الأمور.",
    color: "#B8860B",
  },
  {
    icon: Users,
    title: "مدرسون معتمدون",
    description:
      "كل مدرس على المنصة يخضع لمراجعة الإدارة قبل الاعتماد، وتقييماته تأتي من مراجعات حقيقية كتبها طلاب مسجلون في كورساته.",
    color: "#D62828",
  },
  {
    icon: Smartphone,
    title: "متوافق مع الموبايل",
    description:
      "منصة متجاوبة بالكامل تعمل بسلاسة على جميع الأجهزة من الموبايل إلى الكمبيوتر. تصميم Mobile First يضمن تجربة ممتازة على كل شاشة.",
    color: "#7C3AED",
  },
  {
    icon: TrendingUp,
    title: "تتبع التقدم",
    description:
      "نظام تتبع متقدم يعرض تقدمك في كل كورس ودرس. استكمل المشاهدة من حيث توقفت واعرف استهلاكك من البيانات بدقة.",
    color: "#06B6D4",
  },
];

const STEPS = [
  {
    number: "01",
    title: "أنشئ حسابك مجاناً",
    description:
      "سجل كطالب في دقيقة واحدة. اختر الصف الدراسي والمواد التي تهمك. لا حاجة لبطاقة ائتمان للتسجيل.",
  },
  {
    number: "02",
    title: "اختر كورساتك",
    description:
      "تصفح الكورسات المتاحة من المدرسين المعتمدين. استخدم الفلاتر للعثور على الكورس المناسب لمستواك وميزانيتك.",
  },
  {
    number: "03",
    title: "ابدأ التعلم فوراً",
    description:
      "اشترك في الكورس وابدأ المشاهدة فوراً مع وضع توفير الباقة لتقليل الاستهلاك، وتتبع تقدمك درساً بدرس.",
  },
];

interface LatestReview {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  userName: string;
  userAvatar?: string;
  courseTitle: string;
}

interface PlatformStats {
  students: number;
  teachers: number;
  courses: number;
  lessons: number;
  enrollments: number;
  averageRating: number;
  reviewsCount: number;
}

export function LandingPage() {
  const navigate = useRouterStore((s) => s.navigate);
  const { subjects: catalogSubjects } = useCatalog();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [featuredCourses, setFeaturedCourses] = useState<Course[]>([]);
  const [topTeachers, setTopTeachers] = useState<Teacher[]>([]);
  const [latestReviews, setLatestReviews] = useState<LatestReview[]>([]);

  useEffect(() => {
    let alive = true;

    async function load() {
      const [statsRes, coursesRes, teachersRes, reviewsRes] = await Promise.allSettled([
        fetch("/api/stats").then((r) => r.json()),
        listPublicCourses({ sort: "popular", limit: "6" }),
        fetch("/api/teachers?limit=4").then((r) => r.json()),
        fetch("/api/reviews/latest?limit=3").then((r) => r.json()),
      ]);

      if (!alive) return;

      if (statsRes.status === "fulfilled" && statsRes.value) setStats(statsRes.value);
      if (coursesRes.status === "fulfilled" && coursesRes.value?.data?.courses) {
        setFeaturedCourses(coursesRes.value.data.courses.map(adaptDbCourse));
      }
      if (teachersRes.status === "fulfilled" && teachersRes.value?.teachers) {
        setTopTeachers(
          teachersRes.value.teachers.map(
            (t: Record<string, unknown>): Teacher => ({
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
      }
      if (reviewsRes.status === "fulfilled" && reviewsRes.value?.reviews) {
        setLatestReviews(reviewsRes.value.reviews);
      }
      setLoading(false);
    }

    load();
    return () => {
      alive = false;
    };
  }, []);

  // المواد الفعلية من قاعدة البيانات
  const subjects: Subject[] = catalogSubjects.map((s) => ({
    id: s.id,
    name: s.name,
    nameEn: s.name_en ?? undefined,
    icon: s.icon ?? "BookOpen",
    color: s.color ?? "#1A5F7A",
    sortOrder: 0,
    coursesCount: Number(s.course_count ?? 0),
  }));

  const hasCourses = featuredCourses.length > 0;
  const hasTeachers = topTeachers.length > 0;

  return (
    <div className="flex flex-col">
      {/* HERO SECTION — Logo centered with animations */}
      <section className="relative overflow-hidden hero-bg hero-pattern">
        {/* Decorative blurred blobs */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-32 right-1/4 h-96 w-96 rounded-full bg-primary/20 blur-3xl animate-pulse-glow" />
          <div className="absolute top-20 -left-20 h-80 w-80 rounded-full bg-accent/15 blur-3xl animate-pulse-glow" style={{ animationDelay: "1s" }} />
          <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl animate-pulse-glow" style={{ animationDelay: "2s" }} />
        </div>

        <div className="container relative mx-auto px-4 py-12 md:py-16 lg:py-20">
          <div className="flex flex-col items-center text-center">
            {/* Logo - large, centered, floating */}
            <div className="relative mb-8 animate-fade-in-up">
              {/* Decorative rotating rings */}
              <div className="pointer-events-none absolute inset-0 -m-8 flex items-center justify-center">
                <div className="h-64 w-64 rounded-full border-2 border-dashed border-primary/20 animate-spin-slow md:h-72 md:w-72" />
              </div>
              <div className="pointer-events-none absolute inset-0 -m-12 flex items-center justify-center">
                <div className="h-72 w-72 rounded-full border border-accent/20 animate-spin-reverse-slow md:h-80 md:w-80" />
              </div>

              {/* Glow behind logo */}
              <div className="absolute inset-0 -m-4 rounded-full bg-brand-gradient opacity-30 blur-2xl animate-pulse-glow" />

              {/* Logo - transparent, no background or container */}
              <div className="relative animate-float">
                <img
                  src="/logo.png"
                  alt="بكالوريا بيه - منصة التعليم المصرية"
                  className="h-40 w-40 object-contain drop-shadow-2xl sm:h-48 sm:w-48 md:h-56 md:w-56 lg:h-64 lg:w-64"
                />

                {/* Floating sparkles around logo */}
                <Sparkles className="absolute -top-3 -right-3 h-6 w-6 text-amber-400 animate-bounce-subtle" />
                <Sparkles className="absolute -bottom-2 -left-4 h-5 w-5 text-accent animate-bounce-subtle" style={{ animationDelay: "0.7s" }} />
                <Award className="absolute top-1/2 -right-6 h-5 w-5 text-amber-500 animate-bounce-subtle" style={{ animationDelay: "1.4s" }} />
              </div>
            </div>

            {/* Brand name with shimmer */}
            <div className="animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
              <h1 className="mb-2 text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl">
                <span className="text-shimmer">بكالوريا بيه</span>
              </h1>
              <p className="mb-6 text-sm font-medium text-muted-foreground sm:text-base md:text-lg">
                منصة التعليم المصرية الأولى لطلاب الثانوية العامة
              </p>
            </div>

            {/* Headline */}
            <div className="animate-fade-in-up" style={{ animationDelay: "0.2s" }}>
              <h2 className="mb-4 text-2xl font-bold leading-tight text-foreground sm:text-3xl md:text-4xl lg:text-5xl">
                تعلم بذكاء.
                <span className="text-brand-gradient"> تفوق بثقة.</span>
              </h2>
              <p className="mx-auto mb-8 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base md:text-lg">
                منصة بكالوريا بيه توفر لك أفضل الكورسات التعليمية لطلاب الثانوية العامة في مصر. فيديوهات محمية بتقنية تشفير HLS، خاصية توفير الباقة لتقليل استهلاك الإنترنت، ومدرسون معتمدون. تعلم في أي وقت ومن أي مكان بأسعار تناسب كل الطلاب.
              </p>
            </div>

            {/* CTAs */}
            <div className="animate-fade-in-up flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row" style={{ animationDelay: "0.3s" }}>
              <Button
                size="lg"
                className="w-full bg-brand-gradient text-base shadow-lg shadow-primary/30 transition hover:shadow-xl hover:shadow-primary/40 sm:w-auto"
                onClick={() => navigate("register")}
              >
                <Sparkles className="ms-2 h-5 w-5" />
                ابدأ التعلم مجاناً
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="w-full text-base transition hover:bg-primary/5 sm:w-auto"
                onClick={() => navigate("courses")}
              >
                <PlayCircle className="ms-2 h-5 w-5" />
                تصفح الكورسات
              </Button>
            </div>

            {/* Trust indicators */}
            <div className="animate-fade-in-up mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground sm:gap-6 sm:text-sm" style={{ animationDelay: "0.4s" }}>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                بدون بطاقة ائتمان
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                فيديوهات محمية بعلامة مائية
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                تقييمات فعلية من الطلاب
              </div>
            </div>

            {/* Feature pills */}
            <div className="animate-fade-in-up mt-8 flex flex-wrap items-center justify-center gap-2" style={{ animationDelay: "0.5s" }}>
              <Badge variant="secondary" className="gap-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                <Leaf className="h-3 w-3" />
                توفير الباقة
              </Badge>
              <Badge variant="secondary" className="gap-1 bg-primary/10 text-primary">
                <ShieldCheck className="h-3 w-3" />
                فيديوهات محمية
              </Badge>
              <Badge variant="secondary" className="gap-1 bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">
                <Award className="h-3 w-3" />
                شهادات إتمام
              </Badge>
              <Badge variant="secondary" className="gap-1 bg-accent/10 text-accent">
                <Users className="h-3 w-3" />
                مدرسون مصريون
              </Badge>
            </div>
          </div>
        </div>

        {/* Wave divider */}
        <div className="relative">
          <svg className="h-12 w-full text-background md:h-20" viewBox="0 0 1440 80" preserveAspectRatio="none" fill="currentColor">
            <path d="M0,40 C320,80 720,0 1440,40 L1440,80 L0,80 Z" />
          </svg>
        </div>
      </section>

      {/* STATS BAR — أرقام فعلية من قاعدة البيانات */}
      <section className="border-y bg-card">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-2 gap-4 py-8 md:grid-cols-4">
            {[
              { icon: Users, label: "طالب مسجل", value: formatNumber(stats?.students ?? 0), suffix: "", color: "#1A5F7A" },
              { icon: BookOpen, label: "كورس منشور", value: formatNumber(stats?.courses ?? 0), suffix: "", color: "#D62828" },
              { icon: GraduationCap, label: "مدرس معتمد", value: formatNumber(stats?.teachers ?? 0), suffix: "", color: "#10B981" },
              {
                icon: Star,
                label: stats && stats.reviewsCount > 0 ? `متوسط التقييم (${stats.reviewsCount} تقييم)` : "متوسط التقييم",
                value: stats && stats.reviewsCount > 0 ? String(stats.averageRating) : "—",
                suffix: stats && stats.reviewsCount > 0 ? "/5" : "",
                color: "#B8860B",
              },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                className="group flex flex-col items-center text-center transition hover:scale-105"
                style={{ animation: `fade-in-up 0.6s ease-out ${idx * 0.1}s both` }}
              >
                <div
                  className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl shadow-md transition group-hover:scale-110 group-hover:shadow-lg"
                  style={{ backgroundColor: `${stat.color}20`, color: stat.color }}
                >
                  <stat.icon className="h-7 w-7" />
                </div>
                <div className="text-2xl font-extrabold text-foreground sm:text-3xl">
                  {stat.value}
                  <span style={{ color: stat.color }}>{stat.suffix}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground sm:text-sm">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SUBJECTS */}
      <section className="py-12 md:py-16">
        <div className="container mx-auto px-4">
          <SectionHeading
            title="استكشف حسب المادة"
            subtitle="اختر من بين أهم مواد الثانوية العامة"
            viewAllTarget="courses"
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-8">
            {subjects.map((subject) => (
              <SubjectCard key={subject.id} subject={subject} />
            ))}
          </div>
        </div>
      </section>

      {/* FEATURED COURSES — كورسات فعلية من قاعدة البيانات */}
      <section className="bg-muted/30 py-12 md:py-16">
        <div className="container mx-auto px-4">
          <SectionHeading
            title="كورسات مميزة"
            subtitle="أحدث الكورسات المنشورة على المنصة من المدرسين المعتمدين"
            viewAllTarget="courses"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {loading
              ? Array.from({ length: 6 }).map((_, i) => <CourseCardSkeleton key={i} />)
              : hasCourses
                ? featuredCourses.map((course) => (
                    <CourseCard key={course.id} course={course} />
                  ))
                : (
                  <div className="col-span-full rounded-2xl border border-dashed bg-card p-10 text-center">
                    <BookOpen className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
                    <h3 className="mb-2 text-lg font-bold text-foreground">لا توجد كورسات منشورة بعد</h3>
                    <p className="mx-auto mb-4 max-w-md text-sm text-muted-foreground">
                      المنصة في بدايتها — الكورسات ستظهر هنا فور نشرها من المدرسين المعتمدين. أنت مدرس؟ انضم الآن وانشر كورسك الأول.
                    </p>
                    <Button className="bg-brand-gradient" onClick={() => navigate("register", { role: "TEACHER" })}>
                      انضم كمدرس
                    </Button>
                  </div>
                )}
          </div>
        </div>
      </section>

      {/* WHY US */}
      <section className="py-12 md:py-20">
        <div className="container mx-auto px-4">
          <div className="mb-10 text-center">
            <Badge className="mb-3 bg-brand-gradient-soft text-primary">لماذا بكالوريا بيه؟</Badge>
            <h2 className="mb-3 text-2xl font-bold text-foreground sm:text-3xl md:text-4xl">
              تعليم عالي الجودة يلبي احتياجات الطالب المصري
            </h2>
            <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base">
              صممنا منصتنا خصيصاً لطلاب مصر مع مراعاة ظروف الإنترنت والأجهزة المختلفة. كل ميزة لدينا تحل مشكلة حقيقية يواجهها الطلاب في رحلتهم التعليمية.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, idx) => (
              <Card
                key={feature.title}
                className="group relative overflow-hidden card-hover"
                style={{ animation: `fade-in-up 0.6s ease-out ${idx * 0.1}s both` }}
              >
                {/* Top color stripe */}
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: `linear-gradient(90deg, ${feature.color}, transparent)` }}
                />
                <CardContent className="p-6">
                  <div
                    className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl shadow-md transition group-hover:scale-110 group-hover:rotate-3"
                    style={{ backgroundColor: `${feature.color}20`, color: feature.color }}
                  >
                    <feature.icon className="h-7 w-7" />
                  </div>
                  <h3 className="mb-2 text-lg font-bold text-foreground">{feature.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* DATA SAVER FEATURE */}
      <section className="bg-gradient-to-l from-emerald-50 to-emerald-100/50 py-12 dark:from-emerald-950/30 dark:to-emerald-900/20">
        <div className="container mx-auto px-4">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div>
              <Badge className="mb-3 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                <Leaf className="ms-1 h-3 w-3" />
                ميزة فريدة
              </Badge>
              <h2 className="mb-4 text-2xl font-bold text-foreground sm:text-3xl md:text-4xl">
                توفير الباقة: تعلم أكثر، استهلك أقل
              </h2>
              <p className="mb-6 text-sm leading-relaxed text-muted-foreground sm:text-base">
                نعلم أن باقات الإنترنت في مصر محدودة ومكلفة. لذلك صممنا خاصية "توفير الباقة" التي تجبر جودة الفيديو على 480p محسّنة بدلاً من 720p، مما يقلل استهلاك الإنترنت بنسبة تصل إلى 60%. المنصة تعرض لك استهلاكك التقريبي لكل درس قبل البدء، وتتبع استهلاكك الكلي أثناء المشاهدة.
              </p>
              <ul className="space-y-3">
                {[
                  "جودة 480p محسّنة - واضحة وتستهلك باقة قليلة",
                  "تتبع مباشر للاستهلاك بالميجابايت",
                  "تنبيهات عند تجاوز حد معين من البيانات",
                  "يعمل بشكل ممتاز حتى على شبكات 3G الضعيفة",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2 text-sm text-foreground">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Button className="mt-6 bg-emerald-600 hover:bg-emerald-700" onClick={() => navigate("courses")}>
                جرب الآن مجاناً
              </Button>
            </div>

            <div className="flex justify-center">
              <Card className="w-full max-w-sm shadow-xl">
                <CardContent className="p-6">
                  <DataSaverBadge variant="card" dataMB={120} />
                  <div className="my-4 space-y-3">
                    <div className="flex items-center justify-between rounded-lg bg-muted/50 p-3">
                      <div className="flex items-center gap-2">
                        <Wifi className="h-4 w-4 text-primary" />
                        <span className="text-sm">جودة 720p</span>
                      </div>
                      <span className="text-sm font-bold text-foreground">~280 MB</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
                      <div className="flex items-center gap-2">
                        <Leaf className="h-4 w-4 text-emerald-600" />
                        <span className="text-sm">جودة 480p (توفير)</span>
                      </div>
                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">~120 MB</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3 dark:bg-amber-950/30">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-amber-600" />
                        <span className="text-sm">التوفير</span>
                      </div>
                      <span className="text-sm font-bold text-amber-700 dark:text-amber-400">160 MB (57%)</span>
                    </div>
                  </div>
                  <p className="text-center text-xs text-muted-foreground">
                    *أرقام تقديرية توضيحية لدرس مدته 27 دقيقة
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-12 md:py-20">
        <div className="container mx-auto px-4">
          <div className="mb-10 text-center">
            <Badge className="mb-3 bg-brand-gradient-soft text-primary">بسيطة وسريعة</Badge>
            <h2 className="mb-3 text-2xl font-bold text-foreground sm:text-3xl md:text-4xl">
              ابدأ رحلتك التعليمية في 3 خطوات
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {STEPS.map((step) => (
              <div key={step.number} className="relative text-center">
                <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-brand-gradient text-2xl font-extrabold text-primary-foreground shadow-lg">
                  {step.number}
                </div>
                <h3 className="mb-2 text-lg font-bold text-foreground">{step.title}</h3>
                <p className="mx-auto max-w-xs text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TOP TEACHERS — مدرسون فعليون من قاعدة البيانات */}
      <section className="bg-muted/30 py-12 md:py-16">
        <div className="container mx-auto px-4">
          <SectionHeading
            title="نخبة المدرسين"
            subtitle="مدرسون معتمدون من إدارة المنصة — تقييماتهم من مراجعات الطلاب الفعلية"
            viewAllTarget="courses"
            viewAllParams={{ view: "teachers" }}
          />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {hasTeachers
              ? topTeachers.map((teacher) => (
                  <TeacherCard key={teacher.id} teacher={teacher} />
                ))
              : (
                <div className="col-span-full rounded-2xl border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
                  سيظهر المدرسون المعتمدون هنا بعد انضمامهم إلى المنصة.
                </div>
              )}
          </div>
        </div>
      </section>

      {/* REAL REVIEWS — تقييمات فعلية من الطلاب (تظهر فقط عند وجود مراجعات) */}
      {latestReviews.length > 0 && (
        <section className="py-12 md:py-20">
          <div className="container mx-auto px-4">
            <div className="mb-10 text-center">
              <Badge className="mb-3 bg-brand-gradient-soft text-primary">آراء طلابنا</Badge>
              <h2 className="mb-3 text-2xl font-bold text-foreground sm:text-3xl md:text-4xl">
                تقييمات حقيقية من طلاب مسجلين
              </h2>
              <p className="mx-auto max-w-2xl text-sm text-muted-foreground sm:text-base">
                كل تقييم هنا كتبه طالب مسجل فعلاً في الكورس بعد مشاهدة الدروس — بدون أي مراجعات مزيفة.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {latestReviews.map((r) => (
                <Card key={r.id} className="card-hover relative">
                  <CardContent className="p-6">
                    <Quote className="absolute left-4 top-4 h-8 w-8 text-primary/20" />
                    <div className="mb-4 flex items-center gap-3">
                      <img
                        src={r.userAvatar ?? `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(r.userName)}`}
                        alt={r.userName}
                        className="h-12 w-12 rounded-full"
                      />
                      <div>
                        <div className="font-bold text-foreground">{r.userName}</div>
                        <div className="text-xs text-muted-foreground">{r.courseTitle}</div>
                      </div>
                    </div>
                    <div className="mb-3 flex gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`h-4 w-4 ${i < r.rating ? "fill-amber-400 text-amber-400" : "text-muted"}`} />
                      ))}
                    </div>
                    <p className="text-sm leading-relaxed text-foreground">{r.comment}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="py-12 md:py-16">
        <div className="container mx-auto px-4">
          <div className="relative overflow-hidden rounded-3xl bg-brand-gradient p-8 text-center text-primary-foreground shadow-2xl shadow-primary/30 md:p-16">
            {/* Decorative shapes */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-white/10 blur-3xl animate-pulse-glow" />
              <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-amber-400/20 blur-3xl animate-pulse-glow" style={{ animationDelay: "1.5s" }} />
              <div className="absolute inset-0 hero-pattern opacity-30" />
            </div>
            <div className="relative">
              <Sparkles className="mx-auto mb-4 h-10 w-10 text-amber-300 animate-bounce-subtle" />
              <h2 className="mb-4 text-2xl font-extrabold sm:text-3xl md:text-4xl">
                جاهز لبدء رحلتك نحو التفوق؟
              </h2>
              <p className="mx-auto mb-8 max-w-2xl text-sm text-primary-foreground/90 sm:text-base">
                سجل مجاناً اليوم، تصفح الكورسات، وابدأ التعلم مع أول درس. انضم لطلاب الثانوية العامة الذين يتعلمون معنا الآن.
              </p>
              <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  size="lg"
                  variant="secondary"
                  className="w-full bg-white text-primary hover:bg-white/90 sm:w-auto"
                  onClick={() => navigate("register")}
                >
                  <Heart className="ms-2 h-5 w-5" />
                  سجل مجاناً الآن
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white sm:w-auto"
                  onClick={() => navigate("courses")}
                >
                  تصفح الكورسات
                  <ArrowLeft className="ms-2 h-5 w-5" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
