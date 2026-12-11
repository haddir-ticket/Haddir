import { auth } from "@/auth";
import { adminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";

/** A per-person list must never be stored by a browser or a shared cache. */
const NO_STORE = { "Cache-Control": "no-store" } as const;

const json = (body: unknown, init?: ResponseInit) =>
  NextResponse.json(body, { ...init, headers: { ...NO_STORE, ...((init?.headers as Record<string, string> | undefined) ?? {}) } });

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function signedInEmail() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  return email ? email : null;
}

export async function GET() {
  const email = await signedInEmail();
  if (!email) return json({ favorites: [] });
  const supabase = adminClient();
  if (!supabase) return json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500 });

  const { data, error } = await supabase
    .from("favourites")
    .select("event_id, created_at")
    .ilike("user_email", email)
    .order("created_at", { ascending: false });

  if (error) return json({ favorites: [] });
  return json({ favorites: (data ?? []).map((row) => String(row.event_id)) });
}

export async function POST(request: Request) {
  const email = await signedInEmail();
  if (!email) return json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  const supabase = adminClient();
  if (!supabase) return json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500 });

  const body: unknown = await request.json().catch(() => null);
  const payload = body && typeof body === "object" ? (body as { eventId?: unknown; import?: unknown }) : {};

  const ids = Array.isArray(payload.import)
    ? payload.import.filter((id): id is string => typeof id === "string" && UUID.test(id))
    : typeof payload.eventId === "string" && UUID.test(payload.eventId)
      ? [payload.eventId]
      : [];

  if (!ids.length) return json({ error: "فعالية غير صالحة" }, { status: 400 });

  const rows = ids.map((eventId) => ({ user_email: email, event_id: eventId }));
  const { error } = await supabase.from("favourites").upsert(rows, { onConflict: "user_email,event_id", ignoreDuplicates: true });
  if (error) return json({ error: "تعذر حفظ المفضلة" }, { status: 500 });

  return json({ ok: true, count: rows.length });
}

export async function DELETE(request: Request) {
  const email = await signedInEmail();
  if (!email) return json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  const supabase = adminClient();
  if (!supabase) return json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500 });

  const eventId = new URL(request.url).searchParams.get("eventId") ?? "";
  if (!UUID.test(eventId)) return json({ error: "فعالية غير صالحة" }, { status: 400 });

  const { error } = await supabase.from("favourites").delete().ilike("user_email", email).eq("event_id", eventId);
  if (error) return json({ error: "تعذر حذف المفضلة" }, { status: 500 });
  return json({ ok: true });
}
