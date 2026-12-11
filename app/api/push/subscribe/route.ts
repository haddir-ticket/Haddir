import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { auth } from "@/auth";

/**
 * Stores one browser's push subscription against the signed-in account. The
 * endpoint is the key: a browser that subscribes again (or a second account on
 * the same device) replaces the row instead of adding a second one.
 */

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function POST(request: Request) {
  const session = await auth();
  const userEmail = session?.user?.email?.trim().toLowerCase();
  if (!userEmail) return NextResponse.json({ error: "يرجى تسجيل الدخول" }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const payload = body && typeof body === "object" ? (body as { endpoint?: unknown; keys?: unknown }) : {};
  const keys = payload.keys && typeof payload.keys === "object" ? (payload.keys as { p256dh?: unknown; auth?: unknown }) : {};

  const endpoint = text(payload.endpoint, 2000);
  const p256dh = text(keys.p256dh, 300);
  const authKey = text(keys.auth, 300);
  if (!endpoint.startsWith("https://") || !p256dh || !authKey) {
    return NextResponse.json({ error: "اشتراك غير صالح" }, { status: 400 });
  }

  try {
    const supabase = getAdminSupabase();
    const now = new Date().toISOString();
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        { endpoint, user_email: userEmail, p256dh, auth: authKey, last_seen: now },
        { onConflict: "endpoint" },
      );
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "تعذر تفعيل الإشعارات" }, { status: 500 });
  }
}
