"use client";

import { useEffect, useRef } from "react";
import { ADVERTISER_KEY, advertiserBindings } from "@/lib/live-bindings";
import { subscribeLive } from "@/lib/realtime";
import { DATA_CHANGED_EVENT } from "@/lib/use-resource";

export type Category = { id: string; name: string; price: number; available: number | null; sold: number; rejected: number; entered: number; issued: number };

/** One assigned event with the numbers the database holds for it. */
export type AdvertiserEvent = {
  id: string;
  name: string;
  date: string;
  place: string;
  status: "upcoming" | "ongoing" | "ended";
  /** آخر حجز وصل للفعالية (ليس وقت تحديث تجريبي). */
  updatedAt: string;
  /** حجوزات قيد المراجعة (عدد الحجوزات). */
  review: number;
  /** تذاكر قيد المراجعة (مجموع الكميات). */
  reviewPeople: number;
  /** تذاكر محجوزة ثم رُفضت. */
  rejectedPeople: number;
  /** تذاكر معتمدة. */
  sold: number;
  /** تذاكر صادرة (تُنشأ عند الاعتماد). */
  issued: number;
  /** تذاكر دخلت فعلاً (used_at). */
  entered: number;
  /** قيمة الحجوزات المعتمدة. */
  sales: number;
  /** نسبة المنصة على هذه الفعالية، null يعني غير محددة. */
  platformPercent: number | null;
  /** مبيعات معتمدة × النسبة. */
  platformShare: number | null;
  /** المبيعات ناقص نسبة المنصة. */
  net: number | null;
  /** قيمة الحجوزات قيد المراجعة، غير محتسبة في المبيعات. */
  pendingValue: number;
  categories: Category[];
};

export const statusLabels = { upcoming: "قادمة", ongoing: "جارية", ended: "انتهت" } as const;


export function totals(e: AdvertiserEvent) {
  const capacity = e.categories.reduce((sum, c) => sum + (c.available ?? 0), 0);
  const unlimited = e.categories.some((c) => c.available === null);
  return { sold: e.sold, review: e.review, rejected: e.rejectedPeople, entered: e.entered, issued: e.issued, sales: e.sales, platformPercent: e.platformPercent, platformShare: e.platformShare, net: e.net, pendingValue: e.pendingValue, capacity, unlimited };
}

export async function fetchAdvertiserEvents(): Promise<AdvertiserEvent[]> {
  const response = await fetch("/api/advertiser/events", { cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 403 ? "ما عندك صلاحية" : "تعذّر تحميل الفعاليات");
  const data = await response.json();
  return Array.isArray(data) ? (data as AdvertiserEvent[]) : [];
}

/**
 * Live numbers for the advertiser screens: a booking or a ticket moving means
 * these numbers moved, so the caller's loader runs again. The row-level rules
 * already limit an advertiser to their own events, so no filter is needed here.
 */
export function useAdvertiserLive(refresh: () => void): void {
  const latest = useRef(refresh);
  latest.current = refresh;

  useEffect(() => subscribeLive(advertiserBindings()), []);

  useEffect(() => {
    const onChanged = (event: Event) => {
      const keys = ((event as CustomEvent<string[]>)?.detail ?? []) as string[];
      if (!keys.length || keys.includes(ADVERTISER_KEY)) latest.current();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onChanged);
  }, []);
}
