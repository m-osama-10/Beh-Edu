"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouterStore } from "@/store/router-store";
import { useAuthStore } from "@/store/auth-store";
import { formatPrice, formatNumber, formatRelativeTime } from "@/data/formatters";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  DollarSign,
  TrendingUp,
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  Star,
  Shield,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";
import { toast } from "sonner";

const NAV = [
  { id: "overview", label: "نظرة عامة", icon: LayoutDashboard },
  { id: "users", label: "المستخدمون", icon: Users },
  { id: "teachers", label: "المدرسون", icon: GraduationCap },
  { id: "courses", label: "الكورسات", icon: BookOpen },
  { id: "payments", label: "المدفوعات", icon: DollarSign },
  { id: "reports", label: "التقارير", icon: TrendingUp },
];

interface AdminStats {
  overview: {
    totalUsers: number;
    students: number;
    teachers: number;
    pendingTeachers: number;
    courses: number;
    publishedCourses: number;
    pendingCourses: number;
    enrollments: number;
    revenue: number;
    paymentsCount: number;
    reviewsCount: number;
    certificates: number;
  };
  enrollmentBySubject: Array<{ name: string; enrollments: number; courses: number }>;
  monthlyUsers: Array<{ month: string; count: number }>;
  recentUsers: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    avatarUrl: string | null;
    createdAt: string;
    teacherApproved: boolean | null;
  }>;
  teachers: Array<{
    id: string;
    name: string;
    email: string;
    specialization: string | null;
    approved: boolean;
    verified: boolean;
    rating: number;
    totalCourses: number;
    totalStudents: number;
    totalRevenue: number;
    avatarUrl: string | null;
    userStatus: string;
  }>;
  courses: Array<{
    id: string;
    title: string;
    price: number;
    isPublished: boolean;
    isFeatured: boolean;
    studentCount: number;
    rating: number;
    ratingCount: number;
    subjectName: string;
    teacherName: string;
    createdAt: string;
  }>;
  recentPayments: Array<{
    id: string;
    amount: number;
    currency: string;
    method: string;
    status: string;
    createdAt: string;
    userName: string;
    courseTitle: string;
  }>;
}

interface AdminPaymentItem {
  id: string;
  amount: number;
  method: string;
  status: string;
  reference: string;
  note: string | null;
  createdAt: string;
  courseTitle: string | null;
  studentName: string | null;
  studentEmail: string | null;
}

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: "نشط", className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400" },
  PENDING: { label: "قيد المراجعة", className: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400" },
  SUSPENDED: { label: "معلق", className: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-400" },
  BANNED: { label: "محظور", className: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400" },
};

export function AdminDashboard() {
  const navigate = useRouterStore((s) => s.navigate);
  const { user, isHydrated } = useAuthStore();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/stats", { credentials: "include" });
      if (res.status === 401) {
        navigate("login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "فشل تحميل البيانات");
        setStats(null);
      } else {
        setStats(data);
      }
    } catch {
      toast.error("فشل الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      navigate("login");
      return;
    }
    if (user.role !== "ADMIN") {
      // لوحة الأدمن للأدمن فقط — إعادة التوجيه للوحة الصحيحة
      navigate(user.role === "TEACHER" ? "teacher-dashboard" : "student-dashboard");
      return;
    }
    load();
    loadAdminPayments();
    loadPaySettings();
  }, [isHydrated, user, navigate, load]);

  // ---- المدفوعات الفعلية وإعدادات الدفع ----
  const [adminPayments, setAdminPayments] = useState<{
    items: AdminPaymentItem[];
    summary: { pendingCount: number; completedTotal: number; completedCount: number };
  }>({ items: [], summary: { pendingCount: 0, completedTotal: 0, completedCount: 0 } });
  const [paymentActionId, setPaymentActionId] = useState<string | null>(null);
  const [paySettings, setPaySettings] = useState({ vodafone: "", instapay: "", notes: "" });
  const [savingPay, setSavingPay] = useState(false);

  const loadAdminPayments = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/payments", { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      setAdminPayments({
        items: data.payments ?? [],
        summary: data.summary ?? { pendingCount: 0, completedTotal: 0, completedCount: 0 },
      });
    } catch {
      // بدون بيانات وهمية — تظل فارغة عند فشل الاتصال
    }
  }, []);

  const loadPaySettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", { credentials: "include" });
      if (!res.ok) return;
      const data = await res.json();
      setPaySettings({ vodafone: data.vodafone ?? "", instapay: data.instapay ?? "", notes: data.notes ?? "" });
    } catch {
      // تجاهل
    }
  }, []);

  const savePaySettings = async () => {
    setSavingPay(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(paySettings),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "فشل حفظ الإعدادات");
        return;
      }
      toast.success("تم حفظ إعدادات الدفع — ستظهر للطلاب في السلة");
    } finally {
      setSavingPay(false);
    }
  };

  const handlePaymentAction = async (paymentId: string, action: "confirm" | "reject") => {
    setPaymentActionId(paymentId);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ paymentId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "فشل تنفيذ العملية");
        return;
      }
      toast.success(
        action === "confirm"
          ? "تم تأكيد الدفع وتفعيل اشتراك الطالب فعلياً"
          : "تم رفض العملية وإشعار الطالب"
      );
      loadAdminPayments();
      load();
    } finally {
      setPaymentActionId(null);
    }
  };

  async function setUserStatus(userId: string, status: string, name: string) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ userId, status }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "فشل تحديث الحالة");
      return;
    }
    toast.success(`تم تحديث حالة ${name} إلى: ${STATUS_LABELS[status]?.label ?? status}`);
    load();
  }

  async function setTeacherApproval(teacherId: string, approved: boolean, name: string) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ teacherId, approved }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "فشل التحديث");
      return;
    }
    toast.success(approved ? `تم اعتماد المدرس ${name}` : `تم إلغاء اعتماد ${name}`);
    load();
  }

  async function setCourseFlag(courseId: string, patch: { isPublished?: boolean; isFeatured?: boolean }, title: string) {
    const res = await fetch("/api/admin/courses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ courseId, ...patch }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error ?? "فشل التحديث");
      return;
    }
    toast.success(`تم تحديث الكورس: ${title}`);
    load();
  }

  if (!isHydrated || (loading && !stats)) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <Shield className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
        <h2 className="mb-2 text-lg font-bold">تعذر تحميل لوحة الإدارة</h2>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="ms-2 h-4 w-4" />
          إعادة المحاولة
        </Button>
      </div>
    );
  }

  const o = stats.overview;
  const filteredUsers = stats.recentUsers.filter(
    (u) => !search || u.name.includes(search) || u.email.includes(search),
  );

  const kpiCards = [
    { icon: Users, label: "إجمالي المستخدمين", value: formatNumber(o.totalUsers), sub: `${o.students} طالب`, color: "#1A5F7A" },
    { icon: GraduationCap, label: "المدرسون", value: formatNumber(o.teachers), sub: o.pendingTeachers > 0 ? `${o.pendingTeachers} بانتظار الاعتماد` : "الكل معتمد", color: "#7C3AED" },
    { icon: BookOpen, label: "الكورسات المنشورة", value: formatNumber(o.publishedCourses), sub: o.pendingCourses > 0 ? `${o.pendingCourses} غير منشور` : "لا يوجد مسودات", color: "#10B981" },
    { icon: LayoutDashboard, label: "التسجيلات النشطة", value: formatNumber(o.enrollments), sub: `${o.certificates} شهادة صادرة`, color: "#D62828" },
    { icon: DollarSign, label: "إجمالي المدفوعات المكتملة", value: formatPrice(o.revenue), sub: `${o.paymentsCount} عملية دفع`, color: "#B8860B" },
    { icon: Star, label: "التقييمات المكتوبة", value: formatNumber(o.reviewsCount), sub: "مراجعات فعلية من الطلاب", color: "#06B6D4" },
  ];

  return (
    <div className="container mx-auto px-4 py-6 md:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold text-foreground sm:text-3xl">
            <Shield className="h-7 w-7 text-primary" />
            لوحة الإدارة
          </h1>
          <p className="text-sm text-muted-foreground">كل الأرقام هنا محسوبة فعلياً من قاعدة البيانات لحظة التحديث</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`ms-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          تحديث
        </Button>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="flex flex-wrap">
          {NAV.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id} className="gap-1.5">
              <tab.icon className="h-4 w-4" />
              <span className="hidden sm:inline">{tab.label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {/* ============ OVERVIEW ============ */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {kpiCards.map((kpi) => (
              <Card key={kpi.label}>
                <CardContent className="p-4">
                  <div
                    className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${kpi.color}20`, color: kpi.color }}
                  >
                    <kpi.icon className="h-5 w-5" />
                  </div>
                  <div className="text-xl font-extrabold text-foreground">{kpi.value}</div>
                  <div className="text-[11px] font-medium text-muted-foreground">{kpi.label}</div>
                  <div className="mt-1 text-[10px] text-muted-foreground/70">{kpi.sub}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">المستخدمون الجديدون شهرياً (آخر 12 شهر)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {stats.monthlyUsers.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    لا توجد بيانات كافية بعد
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.monthlyUsers}>
                      <defs>
                        <linearGradient id="usersFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#1A5F7A" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#1A5F7A" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                      <XAxis dataKey="month" fontSize={11} />
                      <YAxis fontSize={11} allowDecimals={false} />
                      <Tooltip />
                      <Area type="monotone" dataKey="count" name="مستخدمون" stroke="#1A5F7A" fill="url(#usersFill)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">التسجيلات حسب المادة</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {stats.enrollmentBySubject.every((s) => s.enrollments === 0) ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    لا توجد تسجيلات بعد
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.enrollmentBySubject.filter((s) => s.enrollments > 0)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                      <XAxis dataKey="name" fontSize={10} />
                      <YAxis fontSize={11} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="enrollments" name="تسجيلات" fill="#1A5F7A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ============ USERS ============ */}
        <TabsContent value="users" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="ابحث بالاسم أو البريد..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pr-9"
              />
            </div>
            <span className="text-sm text-muted-foreground">{filteredUsers.length} مستخدم</span>
          </div>
          <Card>
            <CardContent className="p-0">
              <div className="divide-y">
                {filteredUsers.map((u) => {
                  const st = STATUS_LABELS[u.status] ?? { label: u.status, className: "" };
                  return (
                    <div key={u.id} className="flex flex-wrap items-center gap-3 p-4">
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={u.avatarUrl ?? undefined} alt={u.name} />
                        <AvatarFallback className="bg-primary/10 text-primary">{u.name.charAt(0)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-foreground">{u.name}</span>
                          <Badge variant="outline" className="text-[10px]">
                            {u.role === "ADMIN" ? "إداري" : u.role === "TEACHER" ? "مدرس" : "طالب"}
                          </Badge>
                          <Badge className={`text-[10px] ${st.className}`}>{st.label}</Badge>
                        </div>
                        <div className="text-xs text-muted-foreground" dir="ltr">{u.email}</div>
                        <div className="text-[10px] text-muted-foreground">انضم {formatRelativeTime(u.createdAt)}</div>
                      </div>
                      {u.id !== user?.id && (
                        <div className="flex gap-1">
                          {u.status !== "ACTIVE" && (
                            <Button size="sm" variant="outline" className="h-8 text-emerald-600" onClick={() => setUserStatus(u.id, "ACTIVE", u.name)}>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {u.status !== "SUSPENDED" && (
                            <Button size="sm" variant="outline" className="h-8 text-orange-600" onClick={() => setUserStatus(u.id, "SUSPENDED", u.name)}>
                              <XCircle className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {u.status !== "BANNED" && (
                            <Button size="sm" variant="outline" className="h-8 text-red-600" onClick={() => setUserStatus(u.id, "BANNED", u.name)}>
                              <Ban className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <div className="p-8 text-center text-sm text-muted-foreground">لا يوجد مستخدمون مطابقون للبحث</div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============ TEACHERS ============ */}
        <TabsContent value="teachers" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              <div className="divide-y">
                {stats.teachers.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center gap-3 p-4">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={t.avatarUrl ?? undefined} alt={t.name} />
                      <AvatarFallback className="bg-primary/10 text-primary">{t.name.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-foreground">{t.name}</span>
                        {t.approved ? (
                          <Badge className="bg-emerald-100 text-emerald-700 text-[10px] dark:bg-emerald-950 dark:text-emerald-400">معتمد</Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-700 text-[10px] dark:bg-amber-950 dark:text-amber-400">بانتظار الاعتماد</Badge>
                        )}
                        <Badge variant="outline" className="text-[10px]">{t.specialization || "بدون تخصص"}</Badge>
                      </div>
                      <div className="text-xs text-muted-foreground" dir="ltr">{t.email}</div>
                      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                        <span>كورسات منشورة: <b className="text-foreground">{t.totalCourses}</b></span>
                        <span>طلاب: <b className="text-foreground">{t.totalStudents}</b></span>
                        <span>التقييم: <b className="text-foreground">{t.rating > 0 ? `${t.rating}/5` : "—"}</b></span>
                        <span>إيرادات فعلية: <b className="text-foreground">{formatPrice(t.totalRevenue)}</b></span>
                      </div>
                    </div>
                    {t.approved ? (
                      <Button size="sm" variant="outline" onClick={() => setTeacherApproval(t.id, false, t.name)}>
                        <XCircle className="ms-1 h-3.5 w-3.5 text-amber-600" />
                        إلغاء الاعتماد
                      </Button>
                    ) : (
                      <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setTeacherApproval(t.id, true, t.name)}>
                        <CheckCircle2 className="ms-1 h-3.5 w-3.5" />
                        اعتماد
                      </Button>
                    )}
                  </div>
                ))}
                {stats.teachers.length === 0 && (
                  <div className="p-8 text-center text-sm text-muted-foreground">لا يوجد مدرسون بعد</div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============ COURSES ============ */}
        <TabsContent value="courses" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              <div className="divide-y">
                {stats.courses.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-foreground">{c.title}</span>
                        {c.isPublished ? (
                          <Badge className="bg-emerald-100 text-emerald-700 text-[10px] dark:bg-emerald-950 dark:text-emerald-400">منشور</Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-700 text-[10px] dark:bg-amber-950 dark:text-amber-400">مسودة</Badge>
                        )}
                        {c.isFeatured && <Badge className="bg-amber-100 text-amber-700 text-[10px] dark:bg-amber-950 dark:text-amber-400">مميز</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                        <span>{c.subjectName}</span>
                        <span>{c.teacherName}</span>
                        <span>{formatPrice(c.price)}</span>
                        <span>طلاب: {c.studentCount}</span>
                        <span>التقييم: {c.ratingCount > 0 ? `${c.rating}/5 (${c.ratingCount})` : "—"}</span>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCourseFlag(c.id, { isPublished: !c.isPublished }, c.title)}
                      >
                        {c.isPublished ? "إخفاء" : "نشر"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCourseFlag(c.id, { isFeatured: !c.isFeatured }, c.title)}
                      >
                        {c.isFeatured ? "إزالة التمييز" : "تمييز"}
                      </Button>
                    </div>
                  </div>
                ))}
                {stats.courses.length === 0 && (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    لا توجد كورسات بعد — ستظهر هنا فور إنشاء المدرسين لكورساتهم
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============ PAYMENTS — إدارة فعلية للتأكيد والرفض ============ */}
        <TabsContent value="payments" className="space-y-4">
          {/* ملخص + إعدادات الدفع */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">ملخص المدفوعات الفعلية</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-amber-50 p-3 dark:bg-amber-950/30">
                  <div className="text-xl font-extrabold text-amber-600">{adminPayments.summary.pendingCount}</div>
                  <div className="text-[10px] text-muted-foreground">قيد المراجعة</div>
                </div>
                <div className="rounded-lg bg-emerald-50 p-3 dark:bg-emerald-950/30">
                  <div className="text-xl font-extrabold text-emerald-600">{formatPrice(adminPayments.summary.completedTotal)}</div>
                  <div className="text-[10px] text-muted-foreground">إجمالي مكتمل</div>
                </div>
                <div className="rounded-lg bg-muted p-3">
                  <div className="text-xl font-extrabold">{adminPayments.summary.completedCount}</div>
                  <div className="text-[10px] text-muted-foreground">عملية مكتملة</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">إعدادات الدفع (تظهر للطلاب عند الشراء)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Input
                  value={paySettings.vodafone}
                  onChange={(e) => setPaySettings({ ...paySettings, vodafone: e.target.value })}
                  placeholder="رقم فودافون كاش — مثال: 01012345678"
                  dir="ltr"
                  className="text-left"
                />
                <Input
                  value={paySettings.instapay}
                  onChange={(e) => setPaySettings({ ...paySettings, instapay: e.target.value })}
                  placeholder="عنوان انستاباي — مثال: bakaloria@instapay"
                  dir="ltr"
                  className="text-left"
                />
                <Input
                  value={paySettings.notes}
                  onChange={(e) => setPaySettings({ ...paySettings, notes: e.target.value })}
                  placeholder="ملاحظة للطلاب — مثال: باسم محمد، ارفق رقم العملية"
                />
                <Button size="sm" className="w-full bg-brand-gradient" onClick={savePaySettings} disabled={savingPay}>
                  {savingPay && <Loader2 className="ms-2 h-3 w-3 animate-spin" />}
                  حفظ إعدادات الدفع
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* الطلبات الفعلية */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-base">عمليات الدفع ({adminPayments.items.length})</CardTitle>
              <Button size="sm" variant="outline" onClick={loadAdminPayments}>
                <RefreshCw className="ms-1 h-3 w-3" />
                تحديث
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {adminPayments.items.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  لا توجد عمليات دفع بعد — ستظهر طلبات الشراء هنا عند إتمام الطلاب للدفع من السلة
                </div>
              ) : (
                <div className="divide-y">
                  {adminPayments.items.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                      <div className="min-w-0">
                        <div className="font-bold text-foreground">{p.courseTitle ?? "—"}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.studentName} • {p.studentEmail} • {formatRelativeTime(p.createdAt)}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {p.method} — رقم العملية: <span dir="ltr" className="font-bold">{p.reference}</span>
                          {p.note ? ` • ملاحظة: ${p.note}` : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge
                          className={`text-[10px] ${
                            p.status === "COMPLETED"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
                              : p.status === "PENDING"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400"
                                : "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400"
                          }`}
                        >
                          {p.status === "COMPLETED" ? "مكتملة" : p.status === "PENDING" ? "قيد المراجعة" : "مرفوضة"}
                        </Badge>
                        <span className="font-extrabold text-foreground">{formatPrice(p.amount)}</span>
                        {p.status === "PENDING" && (
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              className="h-7 bg-emerald-600 px-2 text-[11px] hover:bg-emerald-700"
                              onClick={() => handlePaymentAction(p.id, "confirm")}
                              disabled={paymentActionId === p.id}
                            >
                              <CheckCircle2 className="ms-1 h-3 w-3" />
                              تأكيد وتفعيل
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 border-red-200 px-2 text-[11px] text-red-600 hover:bg-red-50"
                              onClick={() => handlePaymentAction(p.id, "reject")}
                              disabled={paymentActionId === p.id}
                            >
                              <XCircle className="ms-1 h-3 w-3" />
                              رفض
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============ REPORTS ============ */}
        <TabsContent value="reports" className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">الكورسات المنشورة حسب المادة</CardTitle>
              </CardHeader>
              <CardContent className="h-80">
                {stats.enrollmentBySubject.every((s) => s.courses === 0) ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    لا توجد كورسات بعد
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.enrollmentBySubject.filter((s) => s.courses > 0)} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                      <XAxis type="number" fontSize={11} allowDecimals={false} />
                      <YAxis type="category" dataKey="name" fontSize={11} width={80} />
                      <Tooltip />
                      <Bar dataKey="courses" name="كورسات" fill="#7C3AED" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">نمو المستخدمين شهرياً</CardTitle>
              </CardHeader>
              <CardContent className="h-80">
                {stats.monthlyUsers.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    لا توجد بيانات كافية بعد
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.monthlyUsers}>
                      <defs>
                        <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.1} />
                      <XAxis dataKey="month" fontSize={11} />
                      <YAxis fontSize={11} allowDecimals={false} />
                      <Tooltip />
                      <Area type="monotone" dataKey="count" name="مستخدمون" stroke="#10B981" fill="url(#growthFill)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
