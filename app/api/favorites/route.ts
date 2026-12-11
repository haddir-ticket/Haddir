import { auth } from "@/auth";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

async function signedInEmail() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  return email ? email : null;
}

export async function GET() {
  const email = await signedInEmail();
  if (!email) return NextResponse.json({ favorites: [] });
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500 });

  const { data, error } = await supabase
    .from("favourites")
    .select("event_id, created_at")
    .ilike("user_email", email)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ favorites: [] });
  return NextResponse.json({ favorites: (data ?? []).map((row) => String(row.event_id)) });
}

export async function POST(request: Request) {
  const email = await signedInEmail();
  if (!email) return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500 });

  const body: unknown = await request.json().catch(() => null);
  const payload = body && typeof body === "object" ? (body as { eventId?: unknown; import?: unknown }) : {};

  const ids = Array.isArray(payload.import)
    ? payload.import.filter((id): id is string => typeof id === "string" && UUID.test(id))
    : typeof payload.eventId === "string" && UUID.test(payload.eventId)
      ? [payload.eventId]
      : [];

  if (!ids.length) return NextResponse.json({ error: "فعالية غير صالحة" }, { status: 400 });

  const rows = ids.map((eventId) => ({ user_email: email, event_id: eventId }));
  const { error } = await supabase.from("favourites").upsert(rows, { onConflict: "user_email,event_id", ignoreDuplicates: true });
  if (error) return NextResponse.json({ error: "تعذر حفظ المفضلة" }, { status: 500 });

  return NextResponse.json({ ok: true, count: rows.length });
}

export async function DELETE(request: Request) {
  const email = await signedInEmail();
  if (!email) return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  const supabase = client();
  if (!supabase) return NextResponse.json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500 });

  const eventId = new URL(request.url).searchParams.get("eventId") ?? "";
  if (!UUID.test(eventId)) return NextResponse.json({ error: "فعالية غير صالحة" }, { status: 400 });

  const { error } = await supabase.from("favourites").delete().ilike("user_email", email).eq("event_id", eventId);
  if (error) return NextResponse.json({ error: "تعذر حذف المفضلة" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
