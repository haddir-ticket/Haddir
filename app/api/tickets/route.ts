import { auth } from "@/auth";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

function formatDate(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Khartoum",
  }).format(new Date(value));
}

function formatTime(value?: string | null) {
  if (!value) return "";
  const [hours, minutes] = value.split(":").map(Number);
  const date = new Date(Date.UTC(2026, 0, 1, hours || 0, minutes || 0));
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(date);
}

export async function GET() {
  const session = await auth();
  const userEmail = session?.user?.email?.trim().toLowerCase();
  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "تعذر تحميل التذاكر" }, { status: 500 });
  }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase
      .from("tickets")
      .select("ticket_no, status, created_at, bookings(quantity, booking_no, events(title, start_date, start_time, city, venue, image))")
      .eq("user_email", userEmail)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const tickets = (data ?? []).map((row) => {
      const booking = row.bookings as {
        quantity?: number;
        events?: { title?: string; start_date?: string; start_time?: string; city?: string; venue?: string; image?: string | null } | null;
      } | null;
      const event = booking?.events ?? null;
      return {
        ticketNumber: row.ticket_no,
        status: row.status === "used" ? "used" : "new",
        attendees: booking?.quantity ?? 1,
        event: {
          title: event?.title || "فعالية",
          date: formatDate(event?.start_date),
          time: formatTime(event?.start_time),
          place: [event?.city, event?.venue].filter(Boolean).join(" — "),
          image: event?.image || undefined,
        },
      };
    });

    return NextResponse.json(tickets, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل التذاكر" }, { status: 500 });
  }
}
