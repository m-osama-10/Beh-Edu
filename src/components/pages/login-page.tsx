"use client";

import { useState } from "react";
import { useRouterStore } from "@/store/router-store";
import { useAuthStore } from "@/store/auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Mail, Lock, Eye, EyeOff, ArrowLeft, User, Shield, GraduationCap } from "lucide-react";
import { toast } from "sonner";

export function LoginPage() {
  const navigate = useRouterStore((s) => s.navigate);
  const { login, loginAs } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    const result = await login(email, password);
    setIsLoading(false);
    if (result.success) {
      toast.success("مرحباً بعودتك! 👋");
      // Use the redirect target returned by the API
      navigate(result.redirectTo as "admin-dashboard" | "teacher-dashboard" | "student-dashboard");
    } else {
      toast.error(result.error ?? "فشل تسجيل الدخول");
    }
  };

  const handleDemoLogin = async (role: "ADMIN" | "TEACHER" | "STUDENT") => {
    setIsLoading(true);
    await loginAs(role);
    setIsLoading(false);
    toast.success("تم تسجيل الدخول بنجاح");
    const target = role === "ADMIN" ? "admin-dashboard" : role === "TEACHER" ? "teacher-dashboard" : "student-dashboard";
    navigate(target);
  };

  return (
    <div className="container mx-auto flex min-h-[calc(100vh-8rem)] items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-brand-gradient">
            { }
            <img src="/logo.png" alt="بكالوريا بيه" className="h-12 w-12 rounded-lg" />
          </div>
          <CardTitle className="text-2xl">تسجيل الدخول</CardTitle>
          <CardDescription>مرحباً بعودتك إلى بكالوريا بيه</CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">البريد الإلكتروني</Label>
              <div className="relative">
                <Mail className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="example@email.com"
                  className="pr-9"
                  dir="ltr"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">كلمة المرور</Label>
                <button
                  type="button"
                  onClick={() => navigate("forgot-password")}
                  className="text-xs text-primary hover:underline"
                >
                  نسيت كلمة المرور؟
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="px-9"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="remember"
                checked={remember}
                onCheckedChange={(v) => setRemember(v === true)}
              />
              <Label htmlFor="remember" className="text-sm cursor-pointer">تذكرني</Label>
            </div>

            <Button type="submit" className="w-full bg-brand-gradient" disabled={isLoading}>
              {isLoading ? "جاري التحقق..." : "تسجيل الدخول"}
              {!isLoading && <ArrowLeft className="ms-2 h-4 w-4" />}
            </Button>
          </form>

          {/* Demo accounts */}
          <div className="mt-6 rounded-lg border border-dashed bg-muted/30 p-3">
            <p className="mb-2 text-center text-xs font-bold text-muted-foreground">
              حسابات تجريبية للتجربة السريعة
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleDemoLogin("STUDENT")}
                className="flex flex-col items-center gap-1 py-3"
              >
                <User className="h-4 w-4" />
                <span className="text-[10px]">طالب</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleDemoLogin("TEACHER")}
                className="flex flex-col items-center gap-1 py-3"
              >
                <GraduationCap className="h-4 w-4" />
                <span className="text-[10px]">مدرس</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleDemoLogin("ADMIN")}
                className="flex flex-col items-center gap-1 py-3"
              >
                <Shield className="h-4 w-4" />
                <span className="text-[10px]">مدير</span>
              </Button>
            </div>
          </div>
        </CardContent>

        <CardFooter className="justify-center">
          <p className="text-sm text-muted-foreground">
            ليس لديك حساب؟{" "}
            <button onClick={() => navigate("register")} className="font-bold text-primary hover:underline">
              إنشاء حساب جديد
            </button>
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
