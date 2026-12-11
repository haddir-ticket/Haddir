import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canUseDashboard } from "@/lib/roles";
import { clockTime, eventDay } from "@/lib/format";
import { adminClient } from "@/lib/supabase-admin";

/** The events a gatekeeper can open a scanner for. */
export async function GET() {
  const role = await getCurrentUserRole();
  if (!(canUseDashboard(role) || role === "organizer" || role === "event_supervisor")) {
    return NextResponse.json({ error: "ما عندك صلاحية لمسح التذاكر" }, { status: 403 });
  }
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase() ?? "";

  try {
    const supabase = adminClient();
    if (!supabase) {
      return NextResponse.json({ error: "تعذّر تحميل الفعاليات" }, { status: 500 });
    }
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
      date: eventDay(row.start_date as string | null),
      time: clockTime(row.start_time as string | null),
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
