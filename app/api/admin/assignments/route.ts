import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canUseDashboard } from "@/lib/roles";

/** Every role that can be assigned to an event. The owner is not assigned: the owner sees everything. */
const ASSIGNABLE_ROLES = ["organizer", "event_supervisor", "admin_supervisor", "advertiser"] as const;
type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function formatDate(value?: string | null) {
  if (!value) return "";
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Khartoum" }).format(new Date(`${value}T00:00:00Z`));
}

export async function GET() {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }

  try {
    const supabase = getAdminSupabase();
    const [eventsResult, organizersResult, assignmentsResult] = await Promise.all([
      supabase.from("events").select("id, title, start_date, city, venue").order("start_date", { ascending: false }).limit(500),
      supabase.from("profiles").select("user_id, role, full_name").in("role", ASSIGNABLE_ROLES).order("user_id", { ascending: true }).limit(1000),
      supabase.from("organizer_events").select("id, event_id, organizer_email, created_at").order("created_at", { ascending: false }),
    ]);
    if (eventsResult.error) throw eventsResult.error;
    if (organizersResult.error) throw organizersResult.error;
    if (assignmentsResult.error) throw assignmentsResult.error;

    const events = (eventsResult.data ?? []).map((row) => ({
      id: String(row.id),
      title: String(row.title ?? "فعالية"),
      date: formatDate(row.start_date as string | null),
      place: [row.city, row.venue].filter(Boolean).join(" — "),
    }));
    const eventById = new Map(events.map((event) => [event.id, event]));
    const members = (organizersResult.data ?? []).map((row) => ({
      email: String(row.user_id ?? "").trim().toLowerCase(),
      name: String(row.full_name ?? "").trim() || String(row.user_id ?? ""),
      role: String(row.role ?? "customer") as AssignableRole,
    }));
    const nameByEmail = new Map(members.map((member) => [member.email, member.name]));
    const roleByEmail = new Map(members.map((member) => [member.email, member.role]));

    const assignments = (assignmentsResult.data ?? []).map((row) => {
      const eventId = String(row.event_id);
      const email = String(row.organizer_email ?? "").trim().toLowerCase();
      return {
        id: String(row.id),
        eventId,
        eventTitle: eventById.get(eventId)?.title ?? "فعالية محذوفة",
        eventDate: eventById.get(eventId)?.date ?? "",
        organizerEmail: email,
        organizerName: nameByEmail.get(email) ?? email,
        memberRole: roleByEmail.get(email) ?? null,
        assignedAt: String(row.created_at ?? ""),
      };
    });

    return NextResponse.json(
      { events, members, assignments, assignableRoles: ASSIGNABLE_ROLES },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "تعذّر تحميل الإسناد" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }

  let body: { eventId?: unknown; organizerEmail?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const organizerEmail = typeof body.organizerEmail === "string" ? body.organizerEmail.trim().toLowerCase() : "";
  if (!/^[0-9a-fA-F-]{36}$/.test(eventId) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(organizerEmail)) {
    return NextResponse.json({ error: "اختر الفعالية والمنظّم" }, { status: 400 });
  }

  try {
    const supabase = getAdminSupabase();
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("user_id, role")
      .eq("user_id", organizerEmail)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile || !(ASSIGNABLE_ROLES as readonly string[]).includes(String(profile.role))) {
      return NextResponse.json({ error: "هذا الحساب دوره لا يُسند إلى فعالية" }, { status: 400 });
    }

    const { error } = await supabase
      .from("event_assignments")
      .upsert({ event_id: eventId, member_email: organizerEmail }, { onConflict: "event_id,member_email" });
    if (error) throw error;

    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذّر حفظ الإسناد" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  try {
    const supabase = getAdminSupabase();
    const { error } = await supabase.from("event_assignments").delete().eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذّر حذف الإسناد" }, { status: 500 });
  }
}
