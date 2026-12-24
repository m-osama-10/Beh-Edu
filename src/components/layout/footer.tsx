"use client";

import { useRouterStore } from "@/store/router-store";
import { useCatalog } from "@/hooks/use-catalog";
import { Mail, MapPin } from "lucide-react";

export function Footer() {
  const navigate = useRouterStore((s) => s.navigate);
  const { subjects } = useCatalog();

  return (
    <footer className="mt-auto border-t bg-card">
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* About */}
          <div>
            <div className="mb-4 flex items-center gap-2">
              <img src="/logo.png" alt="بكالوريا بيه" className="h-10 w-10 rounded-lg" />
              <div>
                <div className="text-base font-extrabold text-foreground">
                  بكالوريا <span className="text-accent">بيه</span>
                </div>
                <div className="text-[10px] text-muted-foreground">منصة التعليم المصرية</div>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              منصة تعليمية مصرية متكاملة لطلاب الثانوية العامة والبكالوريا. نوفر كورسات أونلاين بفيديوهات محمية وبتقنية توفير الباقة لتقليل استهلاك الإنترنت. هدفنا توفير تعليم عالي الجودة بأسعار مناسبة لكل طلاب مصر.
            </p>
          </div>

          {/* Quick links */}
          <div>
            <h4 className="mb-4 font-bold text-foreground">روابط سريعة</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button onClick={() => navigate("home")} className="text-muted-foreground transition hover:text-primary">
                  الرئيسية
                </button>
              </li>
              <li>
                <button onClick={() => navigate("courses")} className="text-muted-foreground transition hover:text-primary">
                  جميع الكورسات
                </button>
              </li>
              <li>
                <button onClick={() => navigate("courses", { view: "teachers" })} className="text-muted-foreground transition hover:text-primary">
                  المدرسون
                </button>
              </li>
              <li>
                <button onClick={() => navigate("about")} className="text-muted-foreground transition hover:text-primary">
                  من نحن
                </button>
              </li>
              <li>
                <button onClick={() => navigate("register", { role: "TEACHER" })} className="text-muted-foreground transition hover:text-primary">
                  انضم كمدرس
                </button>
              </li>
              <li>
                <button onClick={() => navigate("privacy")} className="text-muted-foreground transition hover:text-primary">
                  سياسة الخصوصية
                </button>
              </li>
              <li>
                <button onClick={() => navigate("terms")} className="text-muted-foreground transition hover:text-primary">
                  الشروط والأحكام
                </button>
              </li>
            </ul>
          </div>

          {/* Subjects */}
          <div>
            <h4 className="mb-4 font-bold text-foreground">المواد الدراسية</h4>
            <ul className="space-y-2 text-sm">
              {subjects.slice(0, 6).map((subject) => (
                <li key={subject.id}>
                  <button
                    onClick={() => navigate("courses", { subjectId: subject.id })}
                    className="text-muted-foreground transition hover:text-primary"
                  >
                    {subject.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="mb-4 font-bold text-foreground">تواصل معنا</h4>
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <a href="mailto:support@bakaloriaa-bey.com" className="transition hover:text-primary">
                  support@bakaloriaa-bey.com
                </a>
              </li>
              <li className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                <span>القاهرة، جمهورية مصر العربية</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-8 border-t pt-6 text-center">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} بكالوريا بيه - جميع الحقوق محفوظة. صُنع بكل حب في مصر.
          </p>
        </div>
      </div>
    </footer>
  );
}
