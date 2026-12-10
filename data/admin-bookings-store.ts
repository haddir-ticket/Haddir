"use client";
import { invalidateResource, useResource } from "@/lib/use-resource";

export type AdminBooking = {
  dbId: string;
  id: string;
  ticket: string;
  event: string;
  category: string;
  count: number;
  amount: number;
  receiptAmount: number;
  receiptTime: string;
  bookedAt: string;
  sortAt: string;
  name: string;
  email: string;
  initials: string;
  paymentMethod: { bank: string; beneficiary: string; account: string } | null;
  receiptUrl: string | null;
  status: "pending" | "confirmed" | "unconfirmed";
  late?: boolean;
  mine?: boolean;
  reviewer?: string;
  duplicate?: string;
};

type BookingStatus = "approved" | "rejected";

export const ADMIN_BOOKINGS_KEY = "admin-bookings";

export async function fetchAdminBookings(): Promise<AdminBooking[]> {
  const response = await fetch("/api/admin/bookings", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(response.status === 401 || response.status === 403
      ? "ما عندك صلاحية لعرض الحجوزات."
      : "تعذّر تحميل الحجوزات من قاعدة البيانات.");
  }
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("استجابة الحجوزات غير صالحة.");
  return data as AdminBooking[];
}

/** Full resource: cached data plus the loading and error states. */
export function useAdminBookingsResource() {
  return useResource<AdminBooking[]>(ADMIN_BOOKINGS_KEY, fetchAdminBookings);
}

export function useAdminBookings(): AdminBooking[] {
  return useAdminBookingsResource().data ?? [];
}

/** Ask every mounted bookings screen to refetch. */
export async function refreshAdminBookings() {
  invalidateResource(ADMIN_BOOKINGS_KEY);
}

export async function updateAdminBookingStatus(id: string, status: BookingStatus) {
  const response = await fetch("/api/admin/bookings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, status }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || "تعذّر تحديث حالة الحجز.");
  }
  await refreshAdminBookings();
}
