export type PendingBookingNotice = {
  id: string;
  title: "تم إرسال طلب الحجز";
  body: string;
  status: "في انتظار الموافقة";
  unread: boolean;
  time: string;
};

const STORAGE_KEY = "haddir:pending-booking-notice";

export function savePendingBookingNotice(eventName: string, ticketCount: number) {
  const notice: PendingBookingNotice = {
    id: "pending-booking-" + Date.now(),
    title: "تم إرسال طلب الحجز",
    body: `الفعالية: ${eventName} • عدد التذاكر: ${ticketCount}`,
    status: "في انتظار الموافقة",
    unread: true,
    time: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notice));
  } catch {
    // Storage may be unavailable.
  }
}

export function readPendingBookingNotice(): PendingBookingNotice | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const notice = JSON.parse(raw) as PendingBookingNotice;
    if (
      notice?.title !== "تم إرسال طلب الحجز" ||
      typeof notice.id !== "string" ||
      typeof notice.body !== "string" ||
      typeof notice.time !== "string" ||
      typeof notice.unread !== "boolean"
    ) return null;
    return notice;
  } catch {
    return null;
  }
}

export function setPendingBookingNoticeRead(unread: boolean) {
  const notice = readPendingBookingNotice();
  if (!notice) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...notice, unread }));
  } catch {
    // Storage may be unavailable.
  }
}
