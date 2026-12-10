"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useLiveRefresh } from "@/lib/use-live-refresh";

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
let bookings: AdminBooking[] = [];
let initialized = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getSnapshot = () => bookings;
const notify = () => listeners.forEach((listener) => listener());

export async function refreshAdminBookings() {
  const response = await fetch("/api/admin/bookings", { cache: "no-store" });
  if (!response.ok) throw new Error("تعذر تحميل الحجوزات من قاعدة البيانات.");
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("استجابة الحجوزات غير صالحة.");
  bookings = data as AdminBooking[];
  notify();
}

export function useAdminBookings() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (initialized) return;
    initialized = true;
    void refreshAdminBookings().catch(() => {
      initialized = false;
    });
  }, []);
  useLiveRefresh(refreshAdminBookings);
  return snapshot;
}

export async function updateAdminBookingStatus(id: string, status: BookingStatus) {
  const response = await fetch("/api/admin/bookings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, status }),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.error || "تعذر تحديث حالة الحجز.");
  }
  await refreshAdminBookings();
}
