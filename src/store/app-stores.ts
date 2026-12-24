"use client";

import { create } from "zustand";
import { toast } from "sonner";
import type { VideoQuality } from "@/types";

/**
 * مخزن الإعدادات — تفضيلات عرض محلية (جودة الفيديو وتوفير الباقة).
 */
interface SettingsStore {
  dataSaverMode: boolean;
  preferredQuality: VideoQuality;
  toggleDataSaver: () => void;
  setQuality: (q: VideoQuality) => void;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  dataSaverMode: true,
  preferredQuality: "480P",
  toggleDataSaver: () => set((s) => ({ dataSaverMode: !s.dataSaverMode, preferredQuality: !s.dataSaverMode ? "480P" : s.preferredQuality })),
  setQuality: (q) => set({ preferredQuality: q }),
}));

/**
 * مخزن المفضلة — متزامن فعلياً مع /api/favorites.
 * يبدأ فارغاً ويُحمّل من قاعدة البيانات عند تسجيل الدخول.
 */
interface FavoritesStore {
  favorites: Set<string>;
  loaded: boolean;
  load: () => Promise<void>;
  toggle: (courseId: string) => Promise<void>;
  isFavorite: (courseId: string) => boolean;
  reset: () => void;
}

export const useFavoritesStore = create<FavoritesStore>((set, get) => ({
  favorites: new Set<string>(),
  loaded: false,

  load: async () => {
    try {
      const res = await fetch("/api/favorites", { credentials: "include" });
      if (!res.ok) {
        set({ favorites: new Set(), loaded: true });
        return;
      }
      const data = await res.json();
      set({ favorites: new Set(data.favorites ?? []), loaded: true });
    } catch {
      set({ favorites: new Set(), loaded: true });
    }
  },

  toggle: async (courseId) => {
    const isFav = get().favorites.has(courseId);
    // تحديث متفائل
    set((s) => {
      const next = new Set(s.favorites);
      if (isFav) next.delete(courseId);
      else next.add(courseId);
      return { favorites: next };
    });
    try {
      if (isFav) {
        await fetch(`/api/favorites?courseId=${encodeURIComponent(courseId)}`, {
          method: "DELETE",
          credentials: "include",
        });
      } else {
        await fetch("/api/favorites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ courseId }),
        });
      }
    } catch {
      get().load();
    }
  },

  isFavorite: (courseId) => get().favorites.has(courseId),
  reset: () => set({ favorites: new Set(), loaded: false }),
}));

/**
 * سلة المشتريات — متزامنة فعلياً مع /api/cart (قاعدة البيانات).
 * تبدأ فارغة وتُحمّل عند تسجيل دخول الطالب.
 */
interface CartStore {
  cart: string[];
  loaded: boolean;
  load: () => Promise<void>;
  addToCart: (courseId: string) => Promise<boolean>;
  removeFromCart: (courseId: string) => Promise<void>;
  clearCart: () => void;
  isInCart: (courseId: string) => boolean;
  reset: () => void;
}

export const useCartStore = create<CartStore>((set, get) => ({
  cart: [],
  loaded: false,

  load: async () => {
    try {
      const res = await fetch("/api/cart", { credentials: "include" });
      if (!res.ok) {
        set({ cart: [], loaded: true });
        return;
      }
      const data = await res.json();
      set({ cart: (data.items ?? []).map((i: { courseId: string }) => i.courseId), loaded: true });
    } catch {
      set({ cart: [], loaded: true });
    }
  },

  addToCart: async (courseId) => {
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ courseId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "فشل إضافة الكورس للسلة");
        return false;
      }
      if (!get().cart.includes(courseId)) {
        set((s) => ({ cart: [...s.cart, courseId] }));
      }
      toast.success(data.alreadyInCart ? "الكورس موجود في السلة بالفعل" : "تمت الإضافة إلى السلة");
      return true;
    } catch {
      toast.error("تعذر الاتصال بالسلة");
      return false;
    }
  },

  removeFromCart: async (courseId) => {
    // تحديث متفائل
    set((s) => ({ cart: s.cart.filter((c) => c !== courseId) }));
    try {
      await fetch(`/api/cart?courseId=${encodeURIComponent(courseId)}`, {
        method: "DELETE",
        credentials: "include",
      });
    } catch {
      get().load();
    }
  },

  clearCart: () => set({ cart: [] }),
  isInCart: (courseId) => get().cart.includes(courseId),
  reset: () => set({ cart: [], loaded: false }),
}));

/**
 * مخزن التسجيل في الكورسات — يُحدّث بعد نجاح التسجيل الفعلي عبر الـ API فقط.
 * يبدأ فارغاً — الحالة الحقيقية تُجلب من /api/student/courses.
 */
interface EnrolledStore {
  enrolled: Set<string>;
  enroll: (courseId: string) => void;
  isEnrolled: (courseId: string) => boolean;
  reset: () => void;
}

export const useEnrolledStore = create<EnrolledStore>((set, get) => ({
  enrolled: new Set<string>(),
  enroll: (courseId) =>
    set((s) => {
      const next = new Set(s.enrolled);
      next.add(courseId);
      return { enrolled: next };
    }),
  isEnrolled: (courseId) => get().enrolled.has(courseId),
  reset: () => set({ enrolled: new Set() }),
}));

/**
 * تقدم المشاهدة المحلي — يبدأ فارغاً؛ التقدم الفعلي يُجلب من الـ API عند التشغيل.
 */
interface WatchProgressStore {
  progress: Record<string, { position: number; duration: number; completed: boolean; watchedMB: number }>;
  update: (lessonId: string, position: number, duration: number, watchedMB: number) => void;
  markComplete: (lessonId: string) => void;
  reset: () => void;
}

export const useWatchProgressStore = create<WatchProgressStore>((set) => ({
  progress: {},
  update: (lessonId, position, duration, watchedMB) =>
    set((s) => ({
      progress: {
        ...s.progress,
        [lessonId]: {
          position,
          duration,
          completed: s.progress[lessonId]?.completed ?? false,
          watchedMB,
        },
      },
    })),
  markComplete: (lessonId) =>
    set((s) => ({
      progress: {
        ...s.progress,
        [lessonId]: {
          ...(s.progress[lessonId] ?? { position: 0, duration: 0, watchedMB: 0 }),
          completed: true,
        },
      },
    })),
  reset: () => set({ progress: {} }),
}));
