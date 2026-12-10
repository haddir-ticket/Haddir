import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canUseDashboard } from "@/lib/roles";

function formatDate(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Khartoum",
  }).format(new Date(`${value}T00:00:00Z`));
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

/** The events a gatekeeper can open a scanner for. */
export async function GET() {
  const role = await getCurrentUserRole();
  if (!(canUseDashboard(role) || role === "organizer" || role === "event_supervisor")) {
    return NextResponse.json({ error: "ما عندك صلاحية لمسح التذاكر" }, { status: 403 });
  }
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase() ?? "";

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return NextResponse.json({ error: "تعذّر تحميل الفعاليات" }, { status: 500 });
  }

  try {
    const supabase = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase
      .from("events")
      .select("id, title, start_date, start_time, city, venue, image")
      .order("start_date", { ascending: false })
      .limit(100);
    if (error) throw error;

    // An organizer or an event supervisor opens the gate for the events the
    // dashboard assigned to them; the owner and the administrative supervisor
    // see every event.
    let allowed: Set<string> | null = null;
    if (!canUseDashboard(role)) {
      const { data: assigned, error: assignedError } = await supabase
        .from("event_assignments")
        .select("event_id")
        .eq("member_email", email);
      if (assignedError) throw assignedError;
      allowed = new Set((assigned ?? []).map((row) => String(row.event_id)));
    }

    const today = new Date().toISOString().slice(0, 10);
    const events = (data ?? []).filter((row) => !allowed || allowed.has(String(row.id))).map((row) => ({
      id: row.id as string,
      title: (row.title as string) || "فعالية",
      date: formatDate(row.start_date as string | null),
      time: formatTime(row.start_time as string | null),
      place: [row.city, row.venue].filter(Boolean).join(" — "),
      image: (row.image as string | null) || undefined,
      startDate: (row.start_date as string | null) ?? "",
    }));
    // Tonight's gate first: upcoming events nearest first, then past ones.
    events.sort((a, b) => {
      const aUpcoming = a.startDate >= today;
      const bUpcoming = b.startDate >= today;
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      return aUpcoming ? a.startDate.localeCompare(b.startDate) : b.startDate.localeCompare(a.startDate);
    });

    return NextResponse.json(events, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذّر تحميل الفعاليات" }, { status: 500 });
  }
}
