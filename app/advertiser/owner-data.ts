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

export const money = (n: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n) + " ج.س";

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
