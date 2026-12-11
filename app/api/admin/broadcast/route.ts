import { randomUUID } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { getCurrentUserRole } from "@/lib/admin-authorization";
import { sendPushToEmails } from "@/lib/push";
import { canUseDashboard, isUserRole, ROLE_LABELS, USER_ROLES, type UserRole } from "@/lib/roles";

export const maxDuration = 60;

const TITLE_MAX = 120;
const BODY_MAX = 1000;
const BATCH = 200;

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function audienceLabel(audience: UserRole[]): string {
  if (!audience.length) return "الكل";
  return audience.map((role) => ROLE_LABELS[role]).join("، ");
}

/** Counts per role, and the total, straight from the database. */
async function audienceCounts(supabase: ReturnType<typeof getAdminSupabase>) {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const role of USER_ROLES) {
    const { count } = await supabase.from("profiles").select("user_id", { count: "exact", head: true }).eq("role", role);
    counts[role] = count ?? 0;
    total += count ?? 0;
  }
  return { counts, total };
}

export async function GET() {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });

  try {
    const supabase = getAdminSupabase();
    const [{ counts, total }, recent] = await Promise.all([
      audienceCounts(supabase),
      supabase
        .from("broadcasts")
        .select("id, title, audience_label, sent_by, intended_count, landed_count, created_at")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    return NextResponse.json(
      { counts, total, recent: recent.data ?? [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "تعذر تحميل بيانات الإشعارات" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });

  const session = await auth();
  const sender = session?.user?.email?.trim().toLowerCase() ?? "";
  if (!sender) return NextResponse.json({ error: "يرجى تسجيل الدخول" }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const payload = body && typeof body === "object"
    ? (body as { title?: unknown; body?: unknown; audience?: unknown })
    : {};

  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const message = typeof payload.body === "string" ? payload.body.trim() : "";
  if (title.length < 3 || title.length > TITLE_MAX) {
    return NextResponse.json({ error: `العنوان لازم يكون بين 3 و${TITLE_MAX} حرف` }, { status: 400 });
  }
  if (message.length < 3 || message.length > BODY_MAX) {
    return NextResponse.json({ error: `النص لازم يكون بين 3 و${BODY_MAX} حرف` }, { status: 400 });
  }

  const rawAudience = Array.isArray(payload.audience) ? payload.audience : [];
  const audience: UserRole[] = rawAudience.filter((role): role is UserRole => typeof role === "string" && isUserRole(role));
  if (rawAudience.length && audience.length !== rawAudience.length) {
    return NextResponse.json({ error: "جمهور غير معروف" }, { status: 400 });
  }

  // The id is made here, not by the table, because the bell rows carry it in
  // their dedupe key before the history row exists.
  const broadcastId = randomUUID();

  try {
    const supabase = getAdminSupabase();

    // Recipients: every profile whose role is in the audience, or every profile at all.
    const emails = new Set<string>();
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      let query = supabase.from("profiles").select("user_id, role").range(from, from + pageSize - 1);
      if (audience.length) query = query.in("role", audience);
      const { data, error } = await query;
      if (error) throw error;
      for (const row of data ?? []) {
        const email = String(row.user_id ?? "").trim().toLowerCase();
        if (email) emails.add(email);
      }
      if (!data || data.length < pageSize) break;
    }

    const recipients = [...emails];
    const intended = recipients.length;
    if (!intended) return NextResponse.json({ error: "ما في مستقبلين في هذا الجمهور" }, { status: 400 });

    // Batched so a large audience cannot time out. dedupe_key makes each row
    // unique per broadcast, so a retry of the same send cannot double it.
    let landed = 0;
    for (let i = 0; i < recipients.length; i += BATCH) {
      const chunk = recipients.slice(i, i + BATCH).map((email) => ({
        user_email: email,
        kind: "system",
        title,
        body: message,
        dedupe_key: `broadcast:${broadcastId}:${email}`,
      }));
      const { data: inserted, error: insertError } = await supabase
        .from("notifications")
        .upsert(chunk, { onConflict: "dedupe_key", ignoreDuplicates: true })
        .select("id");
      if (insertError) throw insertError;
      landed += (inserted ?? []).length;
    }

    // The record of the send is written last, once every bell row is in place,
    // so a failed fan-out cannot leave a history row behind claiming a send that
    // never happened. Both counts are known by now, so there is no second write.
    const { error: createError } = await supabase.from("broadcasts").insert({
      id: broadcastId,
      title,
      body: message,
      audience,
      audience_label: audienceLabel(audience),
      sent_by: sender,
      intended_count: intended,
      landed_count: landed,
    });
    if (createError) throw createError;

    // Best effort, after the bell rows and the record are in: a phone that
    // cannot be reached is never a reason to fail a send that already landed.
    try {
      await sendPushToEmails(recipients, { title, body: message, url: "/notifications" });
    } catch {
      /* the send already landed */
    }

    return NextResponse.json({ id: broadcastId, intended, landed });
  } catch {
    await discard(broadcastId);
    return NextResponse.json({ error: "تعذر إرسال الإشعار" }, { status: 500 });
  }
}

/**
 * Undo a failed send: the bell rows this attempt wrote, then its history row if
 * the last step managed to write one. Both deletes are scoped to this attempt's
 * id, and neither is allowed to throw into the response.
 */
async function discard(broadcastId: string): Promise<void> {
  try {
    await getAdminSupabase()
      .from("notifications")
      .delete()
      .like("dedupe_key", `broadcast:${broadcastId}:%`);
  } catch {
    /* the history row still has to go */
  }
  try {
    await getAdminSupabase().from("broadcasts").delete().eq("id", broadcastId);
  } catch {
    /* the caller already answers with the failure */
  }
}
