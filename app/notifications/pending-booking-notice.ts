export type PendingBookingNotice = {
  id: string;
  title: "تم إرسال طلب الحجز";
  body: string;
  status: "في انتظار الموافقة";
  unread: boolean;
  time: string;
  /**
   * The booking this notice belongs to. Without it the notice cannot be checked
   * against the server, so it is never shown: an unverifiable "waiting for
   * approval" card is exactly the stale one that has to go.
   */
  bookingNo?: string;
};

const STORAGE_KEY = "haddir:pending-booking-notices";

export function savePendingBookingNotice(eventName: string, ticketCount: number, bookingNo?: string) {
  const notice: PendingBookingNotice = {
    id: "pending-booking-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
    title: "تم إرسال طلب الحجز",
    body: `الفعالية: ${eventName} • عدد التذاكر: ${ticketCount}`,
    status: "في انتظار الموافقة",
    unread: true,
    time: new Date().toISOString(),
    bookingNo: bookingNo?.trim() || undefined,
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

/** Drop one stored notice: the booking it described is no longer pending. */
export function clearPendingBookingNotice(id: string) {
  const notices = readPendingBookingNotices().filter((notice) => notice.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notices));
  } catch {
    // Storage may be unavailable.
  }
}
