import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canUseDashboard } from "@/lib/roles";

const DATE = new Intl.DateTimeFormat("ar-SD-u-nu-latn", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Khartoum" });
const STAMP = new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
  day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Africa/Khartoum",
});

function formatDate(value?: string | null) {
  if (!value) return "";
  return DATE.format(new Date(`${value}T00:00:00Z`));
}

function formatStamp(value?: string | null) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : STAMP.format(parsed);
}

function statusOf(start?: string | null, end?: string | null, ongoing?: boolean | null) {
  const today = new Date().toISOString().slice(0, 10);
  if (start && start > today) return "upcoming" as const;
  if (ongoing) return "ongoing" as const;
  if (end && end < today) return "ended" as const;
  if (start && start <= today && (!end || end >= today)) return "ongoing" as const;
  return "upcoming" as const;
}

type BookingRow = { id: string; event_id: string | null; tier_id: string | null; status: string | null; quantity: number | null; total: number | null; created_at: string | null };

/**
 * The events an advertiser is assigned to, with the numbers the database actually
 * holds for each one. Nothing here is estimated: every figure is a sum or a count
 * over bookings and tickets, and anything without a source is left out.
 */
export async function GET() {
  const role = await getCurrentUserRole();
  if (!(canUseDashboard(role) || role === "advertiser")) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase() ?? "";

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return NextResponse.json({ error: "تعذّر تحميل الفعاليات" }, { status: 500 });
  }

  try {
    const supabase = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const dashboards = canUseDashboard(role);
    let allowed: Set<string> | null = null;
    if (!dashboards) {
      const { data: assigned, error: assignedError } = await supabase
        .from("event_assignments")
        .select("event_id")
        .eq("member_email", email);
      if (assignedError) throw assignedError;
      allowed = new Set((assigned ?? []).map((row) => String(row.event_id)));
      if (!allowed.size) return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
    }

    const { data: eventRows, error: eventsError } = await supabase
      .from("events")
      .select("id, title, start_date, end_date, is_ongoing, city, venue, platform_percent")
      .order("start_date", { ascending: false })
      .limit(200);
    if (eventsError) throw eventsError;

    const events = (eventRows ?? []).filter((row) => !allowed || allowed.has(String(row.id)));
    if (!events.length) return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
    const ids = events.map((row) => String(row.id));

    const { data: tierRows, error: tiersError } = await supabase
      .from("ticket_tiers")
      .select("id, event_id, name, price, ticket_count, position")
      .in("event_id", ids)
      .order("position", { ascending: true });
    if (tiersError) throw tiersError;

    const { data: bookingRows, error: bookingsError } = await supabase
      .from("bookings")
      .select("id, event_id, tier_id, status, quantity, total, created_at")
      .in("event_id", ids);
    if (bookingsError) throw bookingsError;
    const bookings = (bookingRows ?? []) as BookingRow[];

    // tickets has no event_id, so it is read through the bookings we just loaded.
    const usedByBooking = new Map<string, boolean>();
    const bookingIds = bookings.map((row) => row.id);
    for (let start = 0; start < bookingIds.length; start += 150) {
      const chunk = bookingIds.slice(start, start + 150);
      const { data: ticketRows, error: ticketsError } = await supabase
        .from("tickets")
        .select("booking_id, used_at")
        .in("booking_id", chunk);
      if (ticketsError) throw ticketsError;
      for (const ticket of ticketRows ?? []) {
        usedByBooking.set(String(ticket.booking_id), Boolean(ticket.used_at));
      }
    }

    const summaries = events.map((event) => {
      const eventId = String(event.id);
      const tiers = (tierRows ?? [])
        .filter((tier) => String(tier.event_id) === eventId)
        .map((tier) => ({
          id: String(tier.id),
          name: String(tier.name ?? "فئة"),
          price: Number(tier.price ?? 0),
          available: tier.ticket_count === null || tier.ticket_count === undefined ? null : Number(tier.ticket_count),
          sold: 0, rejected: 0, entered: 0, issued: 0,
        }));
      const byId = new Map(tiers.map((tier) => [tier.id, tier]));

      let sold = 0, issued = 0, entered = 0, rejectedPeople = 0, reviewPeople = 0, review = 0, sales = 0, pendingValue = 0;
      let lastBooking: string | null = null;

      for (const booking of bookings) {
        if (String(booking.event_id) !== eventId) continue;
        const quantity = Number(booking.quantity ?? 0);
        const total = Number(booking.total ?? 0);
        const tier = booking.tier_id ? byId.get(String(booking.tier_id)) : undefined;
        if (booking.created_at && (!lastBooking || booking.created_at > lastBooking)) lastBooking = booking.created_at;

        if (booking.status === "approved") {
          sold += quantity;
          sales += total;
          if (tier) tier.sold += quantity;
          if (usedByBooking.has(booking.id)) {
            issued += 1;
            if (tier) tier.issued += 1;
            if (usedByBooking.get(booking.id)) {
              entered += quantity;
              if (tier) tier.entered += quantity;
            }
          }
        } else if (booking.status === "rejected") {
          rejectedPeople += quantity;
          if (tier) tier.rejected += quantity;
        } else {
          review += 1;
          reviewPeople += quantity;
          pendingValue += total;
        }
      }

      const rate = event.platform_percent === null || event.platform_percent === undefined ? null : Number(event.platform_percent);
      const share = rate === null ? null : Math.round(sales * rate) / 100;
      const net = share === null ? null : sales - share;

      return {
        id: eventId,
        name: String(event.title ?? "فعالية"),
        date: formatDate(event.start_date as string | null),
        place: [event.city, event.venue].filter(Boolean).join(" — "),
        status: statusOf(event.start_date as string | null, event.end_date as string | null, event.is_ongoing as boolean | null),
        updatedAt: formatStamp(lastBooking),
        review,
        reviewPeople,
        rejectedPeople,
        sold,
        issued,
        entered,
        sales,
        platformPercent: rate,
        platformShare: share,
        net,
        pendingValue,
        categories: tiers,
      };
    });

    return NextResponse.json(summaries, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذّر تحميل الفعاليات" }, { status: 500 });
  }
}
