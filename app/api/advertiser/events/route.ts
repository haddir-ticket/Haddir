import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canUseDashboard } from "@/lib/roles";

function formatDate(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Khartoum" }).format(new Date(`${value}T00:00:00Z`));
}

/** The events an advertiser is assigned to. Nothing else is theirs to see. */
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
    let allowed: Set<string> | null = null;
    if (!canUseDashboard(role)) {
      const { data: assigned, error: assignedError } = await supabase
        .from("event_assignments")
        .select("event_id")
        .eq("member_email", email);
      if (assignedError) throw assignedError;
      allowed = new Set((assigned ?? []).map((row) => String(row.event_id)));
      if (!allowed.size) {
        return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
      }
    }

    const { data, error } = await supabase
      .from("events")
      .select("id, title, start_date, city, venue")
      .order("start_date", { ascending: false })
      .limit(200);
    if (error) throw error;

    const events = (data ?? [])
      .filter((row) => !allowed || allowed.has(String(row.id)))
      .map((row) => ({
        id: String(row.id),
        title: String(row.title ?? "فعالية"),
        date: formatDate(row.start_date as string | null),
        place: [row.city, row.venue].filter(Boolean).join(" — "),
      }));

    return NextResponse.json(events, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذّر تحميل الفعاليات" }, { status: 500 });
  }
}
