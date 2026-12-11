import { auth } from "@/auth";
import { buildId } from "@/lib/build-id";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET(request: Request) {
  const session = await auth();
  const userEmail = session?.user?.email?.trim().toLowerCase();
  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  try {
    const { data, error } = await getSupabase()
      .from("notifications")
      .select("id, kind, title, body, ticket_no, read_at, created_at")
      .ilike("user_email", userEmail)
      .order("created_at", { ascending: false });
    if (error) throw error;

    const rows = (data ?? []).map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        body: row.body,
        ticket: row.ticket_no || undefined,
        unread: !row.read_at,
        createdAt: row.created_at,
      }));

    // A page running an older build gets one extra row in the bell. It is derived
    // from the build ids, not stored: a per-user row per deploy would mean
    // thousands of rows and a cleanup nobody asked for. Tapping it applies the
    // update; it disappears once the page is on the current build.
    const clientBuild = new URL(request.url).searchParams.get("build") ?? "";
    const current = buildId();
    const withUpdate = clientBuild && clientBuild !== current
      ? [{ id: "update:" + current, kind: "system", title: "تحديث جديد لحاضر", body: "في نسخة أحدث من التطبيق. اضغط هنا للتحديث.", ticket: undefined, unread: true, createdAt: new Date().toISOString() }, ...rows]
      : rows;

    return NextResponse.json(withUpdate, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحميل الإشعارات" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await auth();
  const userEmail = session?.user?.email?.trim().toLowerCase();
  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  let body: { id?: unknown; all?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  try {
    const supabase = getSupabase();
    const base = supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .ilike("user_email", userEmail);
    const { error } = body.all === true
      ? await base.is("read_at", null)
      : await base.eq("id", String(body.id ?? ""));
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث الإشعارات" }, { status: 500 });
  }
}
