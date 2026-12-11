import { auth } from "@/auth";
import { getCurrentUserRole, isCurrentUserBookingsReviewer } from "@/lib/admin-authorization";
import { sendBookingConfirmation } from "@/lib/email";
import { canUseDashboard } from "@/lib/roles";
import { sendPushToEmails } from "@/lib/push";
import { eventStartMs, signTicketToken, ticketLinkExpiry } from "@/lib/ticket-link";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * The event ids this person may review, or null when their role is not
 * event-scoped (owner and administrative supervisor review everything).
 * An empty set means they were assigned nothing, which is not the same as
 * "everything": the caller must then see no bookings at all.
 */
async function assignedEventIds(
  supabase: ReturnType<typeof getAdminSupabase>,
  role: Awaited<ReturnType<typeof getCurrentUserRole>>,
  email: string,
): Promise<Set<string> | null> {
  if (canUseDashboard(role)) return null;
  const { data, error } = await supabase
    .from("event_assignments")
    .select("event_id")
    .eq("member_email", email);
  if (error) throw error;
  return new Set((data ?? []).map((row) => String(row.event_id)));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Khartoum",
  }).format(new Date(value));
}

export async function GET() {
  if (!(await isCurrentUserBookingsReviewer())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const session = await auth();
    const email = session?.user?.email?.trim().toLowerCase() ?? "";
    const supabase = getAdminSupabase();
    // An event supervisor reviews only the events the dashboard assigned to
    // them. The owner and the administrative supervisor keep every booking.
    const assigned = await assignedEventIds(supabase, await getCurrentUserRole(), email);
    if (assigned && !assigned.size) {
      return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
    }
    const query = supabase
      .from("bookings")
      .select("id, booking_no, quantity, total, status, created_at, user_email, user_name, phone, receipt_url, events(title, platform_percent), ticket_tiers(name), payment_methods(bank, beneficiary, account)")
      .order("created_at", { ascending: false });
    const { data, error } = assigned ? await query.in("event_id", [...assigned]) : await query;
    if (error) throw error;

    const receiptPaths = Array.from(new Set(
      (data ?? []).map((row) => row.receipt_url).filter((path): path is string => Boolean(path)),
    ));
    const signedByPath = new Map<string, string>();
    if (receiptPaths.length) {
      // One batch call instead of a signed-URL round trip per booking.
      const { data: signedList, error: signedError } = await supabase.storage
        .from("booking-receipts")
        .createSignedUrls(receiptPaths, 60 * 10);
      if (signedError) throw signedError;
      for (const item of signedList ?? []) {
        if (item.path && item.signedUrl) signedByPath.set(item.path, item.signedUrl);
      }
    }

    // Which of these bookings already had its ticket scanned at the gate.
    const usedBookings = new Set<string>();
    const bookingIds = (data ?? []).map((row) => String(row.id));
    for (let start = 0; start < bookingIds.length; start += 150) {
      const chunk = bookingIds.slice(start, start + 150);
      const { data: ticketRows } = await supabase.from("tickets").select("booking_id, used_at").in("booking_id", chunk);
      for (const ticket of ticketRows ?? []) {
        if (ticket.used_at) usedBookings.add(String(ticket.booking_id));
      }
    }

    const bookings = (data ?? []).map((row) => {
      const receiptUrl = row.receipt_url ? signedByPath.get(row.receipt_url) ?? null : null;
      const name = row.user_name?.trim() || row.user_email || "عميل";
      return {
        dbId: row.id,
        id: row.booking_no || row.id,
        ticket: row.booking_no || row.id.slice(0, 8),
        event: (row.events as { title?: string } | null)?.title || "فعالية محذوفة",
        eventPercent: (() => { const percent = (row.events as { platform_percent?: number | string | null } | null)?.platform_percent; return percent === null || percent === undefined ? null : Number(percent); })(),
        category: (row.ticket_tiers as { name?: string } | null)?.name || "تذكرة",
        count: row.quantity,
        amount: row.total,
        receiptAmount: row.total,
        receiptTime: row.created_at ? formatDate(row.created_at) : "—",
        bookedAt: row.created_at ? formatDate(row.created_at) : "—",
        sortAt: row.created_at || "",
        name,
        email: row.user_email || "—",
        initials: name.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join(""),
        paymentMethod: row.payment_methods || null,
        receiptUrl,
        used: usedBookings.has(String(row.id)),
        status: row.status === "approved" ? "confirmed" : row.status === "rejected" ? "unconfirmed" : "pending",
      };
    });
    return NextResponse.json(bookings, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to load bookings" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isCurrentUserBookingsReviewer())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { id, status } = body as Record<string, unknown>;
  if (typeof id !== "string" || !uuidPattern.test(id) || !["approved", "rejected"].includes(String(status))) {
    return NextResponse.json({ error: "Invalid booking status" }, { status: 400 });
  }
  try {
    const session = await auth();
    const email = session?.user?.email?.trim().toLowerCase() ?? "";
    const supabase = getAdminSupabase();
    // Refuse before the SQL function runs: the booking has to belong to an
    // event this reviewer was assigned. The function refuses the same thing on
    // its own, so this is the readable error, not the only guard.
    const assigned = await assignedEventIds(supabase, await getCurrentUserRole(), email);
    if (assigned) {
      const { data: target, error: targetError } = await supabase
        .from("bookings")
        .select("event_id")
        .eq("id", id)
        .maybeSingle();
      if (targetError) throw targetError;
      if (!target) return NextResponse.json({ error: "الحجز غير موجود" }, { status: 404 });
      if (!target.event_id || !assigned.has(String(target.event_id))) {
        return NextResponse.json({ error: "هذا الحجز تابع لفعالية غير مسندة لك" }, { status: 403 });
      }
    }
    // Status, ticket and notification are written in one database transaction,
    // so an approval can no longer land without its ticket.
    if (status === "approved") {
      const { data, error } = await supabase.rpc("approve_booking", { p_booking_id: id, p_reviewer: email });
      if (error) {
        if (error.code === "HDR01") return NextResponse.json({ error: "نفدت تذاكر هذه الفئة" }, { status: 409 });
        if (error.code === "HDR05") return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        if (error.code === "HDR06") return NextResponse.json({ error: "هذا الحجز تابع لفعالية غير مسندة لك" }, { status: 403 });
        throw error;
      }
      const row = (Array.isArray(data) ? data[0] : data) as { out_booking_id?: string; out_ticket_no?: string } | null;
      if (!row?.out_booking_id) throw new Error("approval returned no row");
      // The confirmation email is best effort: a mail failure must never undo an
      // approval that is already committed, so it is caught and logged here.
      try {
        const { data: booking } = await supabase
          .from("bookings")
          .select("id, booking_no, quantity, total, user_email, user_name, events(title, start_date, start_time, city, venue), ticket_tiers(name)")
          .eq("id", row.out_booking_id)
          .maybeSingle();
        const recipient = typeof booking?.user_email === "string" ? booking.user_email.trim() : "";
        if (booking && recipient) {
          const event = (booking.events as { title?: string; start_date?: string; start_time?: string; city?: string; venue?: string } | null) ?? null;
          const startMs = eventStartMs(event?.start_date, event?.start_time);
          const token = signTicketToken(String(booking.id), ticketLinkExpiry(startMs));
          const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net").replace(/\/$/, "");
          const when = startMs
            ? new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
                weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Khartoum",
              }).format(new Date(startMs))
            : "";
          const result = await sendBookingConfirmation({
            to: recipient,
            customerName: booking.user_name ?? null,
            eventTitle: event?.title ?? "فعالية",
            when,
            place: [event?.venue, event?.city].filter(Boolean).join(" · "),
            tier: (booking.ticket_tiers as { name?: string } | null)?.name ?? "تذكرة",
            quantity: Number(booking.quantity ?? 1),
            total: booking.total === null || booking.total === undefined ? null : Number(booking.total),
            bookingNo: booking.booking_no ?? null,
            link: site + "/t/" + token,
          });
          if (!result.ok) console.error("booking confirmation email:", result.error);
          // The phone notification is best effort for the same reason the email
          // is: the approval is already committed.
          try {
            await sendPushToEmails([recipient], {
              title: "تم اعتماد حجزك",
              body: (event?.title ?? "فعاليتك") + " — تذكرتك جاهزة",
              url: "/t/" + token,
            });
          } catch (pushError) {
            console.error("booking approval push:", pushError);
          }
        }
      } catch (mailError) {
        console.error("booking confirmation email:", mailError);
      }
      return NextResponse.json({ id: row.out_booking_id, status: "approved", ticketNo: row.out_ticket_no ?? null });
    }

    const { data, error } = await supabase.rpc("reject_booking", { p_booking_id: id, p_reviewer: email });
    if (error) {
      if (error.code === "HDR05") return NextResponse.json({ error: "Booking not found" }, { status: 404 });
      if (error.code === "HDR06") return NextResponse.json({ error: "هذا الحجز تابع لفعالية غير مسندة لك" }, { status: 403 });
      throw error;
    }
    const row = (Array.isArray(data) ? data[0] : data) as { out_booking_id?: string } | null;
    if (!row?.out_booking_id) throw new Error("rejection returned no row");
    return NextResponse.json({ id: row.out_booking_id, status: "rejected", ticketNo: null });
  } catch {
    return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
  }
}