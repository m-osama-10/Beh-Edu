"use client";

/**
 * صفحة السلة الفعلية:
 * - عرض عناصر السلة من قاعدة البيانات مع الأسعار والإجمالي
 * - إتمام الشراء: اختيار وسيلة الدفع + رقم عملية التحويل (فودافون كاش / انستاباي…)
 * - المجاني يُفعّل فوراً، والمدفوع يُراجعه الأدمن ثم يُفعّل تلقائياً
 * - قسم "طلباتي قيد المراجعة" من /api/payments بحالتها الفعلية
 */
import { useState, useEffect, useCallback } from "react";
import { useRouterStore } from "@/store/router-store";
import { useAuthStore } from "@/store/auth-store";
import { useCartStore, useEnrolledStore } from "@/store/app-stores";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { formatPrice, formatNumber } from "@/data/formatters";
import {
  ShoppingCart,
  Trash2,
  Loader2,
  CreditCard,
  BadgeCheck,
  Clock,
  XCircle,
  ArrowLeft,
  ShieldCheck,
  Info,
} from "lucide-react";
import { toast } from "sonner";

interface CartItem {
  cartItemId: string;
  courseId: string;
  title: string;
  price: number;
  discountPrice: number | null;
  finalPrice: number;
  coverImageUrl: string | null;
  subjectName?: string;
  subjectColor?: string;
  teacherName?: string;
  totalLessons: number;
}

interface MyPayment {
  id: string;
  amount: number;
  method: string;
  status: string;
  reference: string;
  createdAt: string;
  courseTitle: string | null;
}

const METHOD_LABELS: Record<string, string> = {
  VODAFONE_CASH: "فودافون كاش",
  INSTAPAY: "انستاباي InstaPay",
  ETISALAT_CASH: "اتصالات كاش",
  ORANGE_CASH: "أورانج كاش",
  FAWRY: "فوري",
  CARD: "بطاقة بنكية",
};

const PAYMENT_METHOD_OPTIONS = [
  { value: "VODAFONE_CASH", label: "فودافون كاش", hint: "حوّل على رقم فودافون كاش الموضح أدناه" },
  { value: "INSTAPAY", label: "انستاباي InstaPay", hint: "حوّل عبر تطبيق البنك على عنوان انستاباي" },
  { value: "ETISALAT_CASH", label: "اتصالات كاش", hint: "حوّل على رقم اتصالات كاش" },
  { value: "ORANGE_CASH", label: "أورانج كاش", hint: "حوّل على رقم أورانج كاش" },
];

const STATUS_BADGE = (status: string) => {
  switch (status) {
    case "PENDING":
      return { label: "قيد المراجعة", cls: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400", icon: Clock };
    case "COMPLETED":
      return { label: "مكتملة", cls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400", icon: BadgeCheck };
    case "FAILED":
      return { label: "مرفوضة", cls: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400", icon: XCircle };
    default:
      return { label: status, cls: "bg-muted text-muted-foreground", icon: Clock };
  }
};

export function CartPage() {
  const navigate = useRouterStore((s) => s.navigate);
  const { user, isHydrated } = useAuthStore();
  const cartCourseIds = useCartStore((s) => s.cart);
  const removeFromCart = useCartStore((s) => s.removeFromCart);
  const markEnrolled = useEnrolledStore((s) => s.enroll);
  const clearCartLocal = useCartStore((s) => s.clearCart);

  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  // Checkout state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [method, setMethod] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [payConfig, setPayConfig] = useState<{ vodafone: string; instapay: string; notes: string }>({
    vodafone: "",
    instapay: "",
    notes: "",
  });

  // طلباتي قيد المراجعة
  const [myPayments, setMyPayments] = useState<MyPayment[]>([]);

  const loadCart = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/cart", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPayments = useCallback(async () => {
    try {
      const res = await fetch("/api/payments", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setMyPayments(data.payments ?? []);
      }
    } catch {
      // الطلبات تظل فارغة — لا بيانات وهمية
    }
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      navigate("login");
      return;
    }
    if (user.role !== "STUDENT") {
      navigate("student-dashboard");
      return;
    }
    loadCart();
    loadPayments();
    fetch("/api/payment-config")
      .then((r) => r.json())
      .then((d) => setPayConfig(d))
      .catch(() => null);
  }, [isHydrated, user, navigate, loadCart, loadPayments]);

  if (!isHydrated || !user || user.role !== "STUDENT") {
    return (
      <div className="container mx-auto flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const handleCheckout = async () => {
    if (!method) {
      toast.error("اختر وسيلة الدفع");
      return;
    }
    if (reference.trim().length < 4) {
      toast.error("أدخل رقم عملية التحويل (4 أرقام/أحرف على الأقل)");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ method, reference: reference.trim(), note: note.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "فشل إتمام الشراء");
        return;
      }
      // تفعيل فوري للكورسات المجانية
      for (const a of data.activated ?? []) markEnrolled(a.courseId);
      clearCartLocal();
      toast.success(data.message ?? "تم إرسال طلب الشراء");
      setCheckoutOpen(false);
      setMethod("");
      setReference("");
      setNote("");
      await Promise.all([loadCart(), loadPayments()]);
      if ((data.activated ?? []).length > 0) {
        toast.success("الكورسات المجانية أصبحت متاحة الآن في لوحتك");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const pendingPayments = myPayments.filter((p) => p.status === "PENDING");

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 md:py-10">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-gradient-soft text-primary">
          <ShoppingCart className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-foreground font-display">سلة المشتريات</h1>
          <p className="text-sm text-muted-foreground">{items.length} كورس — الإجمالي: {formatPrice(total)}</p>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="سلتك فارغة"
          description="تصفّح الكورسات وأضف ما يعجبك ثم أتمم الشراء من هنا."
          actionLabel="تصفّح الكورسات"
          onAction={() => navigate("courses")}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Items */}
          <div className="space-y-3">
            {items.map((item) => (
              <Card key={item.courseId}>
                <CardContent className="flex items-center gap-3 p-3">
                  <div
                    onClick={() => navigate("course-detail", { courseId: item.courseId })}
                    className="h-16 w-28 flex-shrink-0 cursor-pointer overflow-hidden rounded-lg bg-muted"
                  >
                    {item.coverImageUrl ? (
                      <img src={item.coverImageUrl} alt={item.title} className="h-full w-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3
                      onClick={() => navigate("course-detail", { courseId: item.courseId })}
                      className="cursor-pointer truncate text-sm font-bold text-foreground hover:text-primary"
                    >
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.teacherName ?? "—"} • {formatNumber(item.totalLessons)} درس
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      {item.discountPrice !== null && item.discountPrice < item.price && (
                        <span className="text-xs text-muted-foreground line-through">{formatPrice(item.price)}</span>
                      )}
                      <span className={`text-sm font-extrabold ${item.finalPrice === 0 ? "text-emerald-600" : "text-primary"}`}>
                        {item.finalPrice === 0 ? "مجاني" : formatPrice(item.finalPrice)}
                      </span>
                    </div>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={async () => {
                      await removeFromCart(item.courseId);
                      loadCart();
                    }}
                    aria-label="إزالة من السلة"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Summary + Checkout */}
          <div className="space-y-4">
            <Card className="lg:sticky lg:top-20">
              <CardHeader>
                <CardTitle className="text-base">ملخص الطلب</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">عدد الكورسات</span>
                  <span className="font-bold">{items.length}</span>
                </div>
                <div className="flex items-center justify-between border-t pt-3">
                  <span className="text-sm font-bold">الإجمالي</span>
                  <span className="text-xl font-extrabold text-primary">{formatPrice(total)}</span>
                </div>
                <Button className="w-full bg-brand-gradient" onClick={() => setCheckoutOpen(!checkoutOpen)}>
                  <CreditCard className="ms-2 h-4 w-4" />
                  إتمام الشراء
                </Button>
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />
                  الدفع عبر تحويل محفظة إلكترونية برقم عملية فعلي — يُفعّل اشتراكك بعد مراجعة الأدمن، والكورسات المجانية تُفعّل فوراً.
                </p>
              </CardContent>
            </Card>

            {/* Checkout form */}
            {checkoutOpen && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">بيانات الدفع</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* تعليمات الأدمن الفعلية */}
                  {(payConfig.vodafone || payConfig.instapay || payConfig.notes) && (
                    <div className="rounded-lg bg-primary/5 p-3 text-xs leading-relaxed">
                      <p className="mb-1 flex items-center gap-1 font-bold text-primary">
                        <Info className="h-3.5 w-3.5" />
                        تعليمات التحويل
                      </p>
                      {payConfig.vodafone && (
                        <p className="text-foreground">فودافون كاش: <span className="font-bold" dir="ltr">{payConfig.vodafone}</span></p>
                      )}
                      {payConfig.instapay && (
                        <p className="text-foreground">انستاباي: <span className="font-bold" dir="ltr">{payConfig.instapay}</span></p>
                      )}
                      {payConfig.notes && <p className="mt-1 text-muted-foreground">{payConfig.notes}</p>}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label>وسيلة الدفع *</Label>
                    <Select value={method} onValueChange={setMethod}>
                      <SelectTrigger><SelectValue placeholder="اختر وسيلة الدفع" /></SelectTrigger>
                      <SelectContent>
                        {PAYMENT_METHOD_OPTIONS.map((m) => (
                          <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {method && (
                      <p className="text-[11px] text-muted-foreground">
                        {PAYMENT_METHOD_OPTIONS.find((m) => m.value === method)?.hint}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label>رقم عملية التحويل *</Label>
                    <Input
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="مثال: 93452108"
                      dir="ltr"
                      className="text-left"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      الرقم الذي يظهر بعد التحويل من المحفظة — سيتم التحقق منه فعلياً قبل التفعيل.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label>ملاحظة (اختياري)</Label>
                    <Textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="أي تفاصيل تريد إخبار الإدارة بها…"
                    />
                  </div>

                  <Button className="w-full bg-brand-gradient" onClick={handleCheckout} disabled={submitting}>
                    {submitting ? (
                      <>
                        <Loader2 className="ms-2 h-4 w-4 animate-spin" />
                        جاري الإرسال...
                      </>
                    ) : (
                      <>
                        تأكيد الشراء
                        <ArrowLeft className="ms-2 h-4 w-4" />
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* طلباتي قيد المراجعة — حالتها الفعلية */}
      {myPayments.length > 0 && (
        <div className="mt-10">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
            <Clock className="h-5 w-5 text-primary" />
            طلبات الشراء ({pendingPayments.length} قيد المراجعة)
          </h2>
          <div className="space-y-2">
            {myPayments.map((p) => {
              const badge = STATUS_BADGE(p.status);
              const Icon = badge.icon;
              return (
                <Card key={p.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{p.courseTitle ?? "—"}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {METHOD_LABELS[p.method] ?? p.method} • رقم العملية: <span dir="ltr">{p.reference}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge className={`text-[10px] ${badge.cls}`}>
                        <Icon className="ms-1 h-3 w-3" />
                        {badge.label}
                      </Badge>
                      <span className="font-extrabold text-primary">{formatPrice(p.amount)}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
