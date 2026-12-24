"use client";

/**
 * هوك لجلب البيانات المرجعية من /api/catalog (المواد والصفوف الفعلية).
 * يخزن النتيجة في الذاكرة لتفادي تكرار الطلبات بين المكونات.
 */
import { useEffect, useState } from "react";

export interface CatalogSubject {
  id: string;
  name: string;
  name_en: string | null;
  icon: string | null;
  color: string | null;
  course_count: string | number;
}

export interface CatalogGrade {
  id: string;
  name: string;
  name_en: string | null;
  level: number;
  course_count: string | number;
}

let cache: { subjects: CatalogSubject[]; grades: CatalogGrade[] } | null = null;
let inflight: Promise<{ subjects: CatalogSubject[]; grades: CatalogGrade[] }> | null = null;

async function fetchCatalog() {
  if (cache) return cache;
  if (!inflight) {
    inflight = fetch("/api/catalog")
      .then((r) => r.json())
      .then((data) => {
        cache = {
          subjects: data.subjects ?? [],
          grades: data.grades ?? [],
        };
        return cache;
      })
      .catch(() => ({ subjects: [], grades: [] }))
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useCatalog() {
  const [catalog, setCatalog] = useState(cache ?? { subjects: [], grades: [] });

  useEffect(() => {
    let alive = true;
    fetchCatalog().then((c) => {
      if (alive) setCatalog(c);
    });
    return () => {
      alive = false;
    };
  }, []);

  return catalog;
}
