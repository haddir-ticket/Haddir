import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canUseDashboard } from "@/lib/roles";
import { parseEntryCode, parseTicketQr } from "@/lib/ticket-qr";

type ScanRow = {
  out_status?: string | null;
  out_ticket_no?: string | null;
  out_holder?: string | null;
  out_people?: number | null;
  out_tier?: string | null;
  out_event?: string | null;
  out_used_at?: string | null;
  out_used_by?: string | null;
};

export async function POST(request: Request) {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "سجّل الدخول بحساب حاضر" }, { status: 401 });
  }

  const role = await getCurrentUserRole();
  const canScanEveryEvent = canUseDashboard(role);
  const eventScoped = role === "organizer" || role === "event_supervisor";
  if (!(canScanEveryEvent || eventScoped)) {
    return NextResponse.json({ error: "ما عندك صلاحية لمسح التذاكر" }, { status: 403 });
  }

  let body: { code?: unknown; eventId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const code = parseTicketQr(body.code) ?? parseEntryCode(body.code);
  if (!code) {
    return NextResponse.json({ status: "invalid", ticket: "" }, { headers: { "Cache-Control": "no-store" } });
  }
  // A missing or malformed event id used to become null, and the SQL function
  // then skipped the assignment check. For an organizer or an event supervisor
  // that is now a refusal: they always scan on a named event. Only the owner and
  // the administrative supervisor may scan without one.
  const rawEventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const eventId = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(rawEventId)
    ? rawEventId
    : null;
  if (!eventId && !canScanEveryEvent) {
    return NextResponse.json(
      { status: "event-required", ticket: "", error: "لازم تحدد الفعالية قبل المسح" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return NextResponse.json({ error: "تعذّر التحقق من التذكرة" }, { status: 500 });
  }

  try {
    const supabase = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase.rpc("scan_ticket", {
      p_code: code,
      p_event_id: eventId,
      p_scanner: email,
    });
    if (error) throw error;

    const row = (Array.isArray(data) ? data[0] : data) as ScanRow | null;
    return NextResponse.json(
      {
        status: row?.out_status ?? "invalid",
        ticket: row?.out_ticket_no ?? "",
        holder: row?.out_holder ?? undefined,
        people: row?.out_people ?? undefined,
        tier: row?.out_tier ?? undefined,
        event: row?.out_event ?? undefined,
        usedAt: row?.out_used_at ?? undefined,
        usedBy: row?.out_used_by ?? undefined,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "تعذّر التحقق من التذكرة" }, { status: 500 });
  }
}
