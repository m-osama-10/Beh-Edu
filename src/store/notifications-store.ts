"use client";

/**
 * مخزن الإشعارات — يجلب الإشعارات الفعلية من /api/notifications.
 * يُحمّل عند تسجيل الدخول، وتُحدّث الحالة عبر الـ API فعلياً.
 */
import { create } from "zustand";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  link?: string;
  createdAt: string;
}

interface NotificationsStore {
  notifications: AppNotification[];
  unreadCount: number;
  loaded: boolean;
  load: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  reset: () => void;
}

export const useNotifications = create<NotificationsStore>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  loaded: false,

  load: async () => {
    try {
      const res = await fetch("/api/notifications", { credentials: "include" });
      if (!res.ok) {
        set({ notifications: [], unreadCount: 0, loaded: true });
        return;
      }
      const data = await res.json();
      set({
        notifications: data.notifications ?? [],
        unreadCount: data.unreadCount ?? 0,
        loaded: true,
      });
    } catch {
      set({ notifications: [], unreadCount: 0, loaded: true });
    }
  },

  markAsRead: async (id) => {
    // تحديث متفائل ثم استدعاء فعلي
    set((s) => {
      const notifications = s.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
      return {
        notifications,
        unreadCount: notifications.filter((n) => !n.isRead).length,
      };
    });
    try {
      await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id }),
      });
    } catch {
      get().load();
    }
  },

  markAllAsRead: async () => {
    set((s) => ({
      notifications: s.notifications.map((n) => ({ ...n, isRead: true })),
      unreadCount: 0,
    }));
    try {
      await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ all: true }),
      });
    } catch {
      get().load();
    }
  },

  deleteNotification: async (id) => {
    set((s) => {
      const notifications = s.notifications.filter((n) => n.id !== id);
      return {
        notifications,
        unreadCount: notifications.filter((n) => !n.isRead).length,
      };
    });
    try {
      await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
    } catch {
      get().load();
    }
  },

  reset: () => set({ notifications: [], unreadCount: 0, loaded: false }),
}));
