export type PendingBookingNotice = {
  id: string;
  title: "تم إرسال طلب الحجز";
  body: string;
  status: "في انتظار الموافقة";
  unread: boolean;
  time: string;
};

const STORAGE_KEY = "haddir:pending-booking-notices";

export function savePendingBookingNotice(eventName: string, ticketCount: number) {
  const notice: PendingBookingNotice = {
    id: "pending-booking-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
    title: "تم إرسال طلب الحجز",
    body: `الفعالية: ${eventName} • عدد التذاكر: ${ticketCount}`,
    status: "في انتظار الموافقة",
    unread: true,
    time: new Date().toISOString(),
  };
  try {
    const existing = readPendingBookingNotices();
    localStorage.setItem(STORAGE_KEY, JSON.stringify([notice, ...existing]));
  } catch {
    // Storage may be unavailable.
  }
}

export function readPendingBookingNotices(): PendingBookingNotice[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((notice): notice is PendingBookingNotice =>
      notice?.title === "تم إرسال طلب الحجز" &&
      typeof notice.id === "string" &&
      typeof notice.body === "string" &&
      typeof notice.status === "string" &&
      typeof notice.time === "string" &&
      typeof notice.unread === "boolean"
    );
  } catch {
    return [];
  }
}

export function setPendingBookingNoticeRead(id: string, unread: boolean) {
  const notices = readPendingBookingNotices();
  const updated = notices.map((notice) => notice.id === id ? { ...notice, unread } : notice);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Storage may be unavailable.
  }
}
