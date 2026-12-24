"use client";

import { create } from "zustand";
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
 * سلة المشتريات — حالة محلية (السلة قيد الربط ببوابات الدفع)
 */
interface CartStore {
  cart: string[];
  addToCart: (courseId: string) => void;
  removeFromCart: (courseId: string) => void;
  clearCart: () => void;
  isInCart: (courseId: string) => boolean;
}

export const useCartStore = create<CartStore>((set, get) => ({
  cart: [],
  addToCart: (courseId) =>
    set((s) => (s.cart.includes(courseId) ? s : { cart: [...s.cart, courseId] })),
  removeFromCart: (courseId) => set((s) => ({ cart: s.cart.filter((c) => c !== courseId) })),
  clearCart: () => set({ cart: [] }),
  isInCart: (courseId) => get().cart.includes(courseId),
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
