import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canChangeRole, canUseDashboard, isUserRole, type UserRole } from "@/lib/roles";

/** Roles that are assigned to an event when they are set. */
const ASSIGNABLE_ROLES: UserRole[] = ["organizer", "event_supervisor", "admin_supervisor", "advertiser"];

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const PER_PAGE = 25;

/**
 * The users table: 25 rows a page, searched and filtered in the database so the
 * query covers every account, not only the page on screen.
 */
export async function GET(request: Request) {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }

  const url = new URL(request.url);
  const term = (url.searchParams.get("q") ?? "").trim();
  const roleFilter = url.searchParams.get("role") ?? "";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);

  try {
    const supabase = getAdminSupabase();
    let query = supabase
      .from("profiles")
      .select("user_id, role, phone, full_name", { count: "exact" });

    if (roleFilter && isUserRole(roleFilter)) query = query.eq("role", roleFilter);
    if (term) {
      // Commas and parentheses would break the or() filter, so they are dropped.
      const safe = term.replace(/[%,()*"\\]/g, " ").trim();
      if (safe) query = query.or(`user_id.ilike.%${safe}%,full_name.ilike.%${safe}%,phone.ilike.%${safe}%`);
    }

    const from = (page - 1) * PER_PAGE;
    const { data, count, error } = await query
      .order("user_id", { ascending: true })
      .range(from, from + PER_PAGE - 1);
    if (error) throw error;

    const emails = (data ?? []).map((row) => String(row.user_id ?? "").trim().toLowerCase()).filter(Boolean);
    const assignedByEmail = new Map<string, { count: number; titles: string[] }>();
    if (emails.length) {
      const { data: assignments } = await supabase
        .from("event_assignments")
        .select("member_email, event_id, events(title)")
        .in("member_email", emails);
      for (const row of assignments ?? []) {
        const email = String(row.member_email ?? "").toLowerCase();
        const entry = assignedByEmail.get(email) ?? { count: 0, titles: [] };
        entry.count += 1;
        const title = (row.events as { title?: string } | null)?.title;
        if (title && entry.titles.length < 3) entry.titles.push(title);
        assignedByEmail.set(email, entry);
      }
    }

    const users = (data ?? []).map((row) => {
      const email = String(row.user_id ?? "");
      const storedName = String(row.full_name ?? "").trim();
      const assignment = assignedByEmail.get(email.trim().toLowerCase());
      return {
        email,
        name: storedName || null,
        role: (row.role === "admin" ? "owner" : row.role) as UserRole,
        phone: row.phone ?? null,
        assignedCount: assignment?.count ?? 0,
        assignedEvents: assignment?.titles ?? [],
      };
    });

    const total = count ?? 0;
    return NextResponse.json(
      { users, total, page, perPage: PER_PAGE, pages: Math.max(1, Math.ceil(total / PER_PAGE)), actorRole },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "تعذر تحميل المستخدمين" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }

  let body: { email?: unknown; role?: unknown; eventId?: unknown; fullName?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; role?: unknown; eventId?: unknown; fullName?: unknown };
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const eventId = typeof body.eventId === "string" && /^[0-9a-fA-F-]{36}$/.test(body.eventId) ? body.eventId : "";
  const nextRole = body.role;
  if (!email) {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  // Writing a display name is its own action: it never touches the role. Open to
  // the owner and the administrative supervisor, the same two roles as the page.
  if (typeof body.fullName === "string") {
    const cleanName = body.fullName.replace(/\s+/g, " ").trim();
    if (!cleanName) return NextResponse.json({ error: "اكتب الاسم أولاً" }, { status: 400 });
    if (cleanName.length > 80) return NextResponse.json({ error: "الاسم أطول من 80 حرفاً" }, { status: 400 });

    try {
      const supabase = getAdminSupabase();
      const { data: person, error: personError } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("user_id", email)
        .maybeSingle();
      if (personError) throw personError;
      if (!person) return NextResponse.json({ error: "ما لقينا هذا المستخدم" }, { status: 404 });

      const { error: nameError } = await supabase
        .from("profiles")
        .update({ full_name: cleanName })
        .eq("user_id", email);
      if (nameError) throw nameError;

      return NextResponse.json({ email, name: cleanName }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return NextResponse.json({ error: "تعذّر حفظ الاسم" }, { status: 500 });
    }
  }

  if (!isUserRole(nextRole)) {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  try {
    const supabase = getAdminSupabase();
    const { data: existing, error: readError } = await supabase
      .from("profiles")
      .select("role")
      .eq("user_id", email)
      .maybeSingle();

    if (readError) throw readError;
    if (!existing) return NextResponse.json({ error: "ما لقينا هذا المستخدم" }, { status: 404 });

    const currentRole = (existing.role === "admin" ? "owner" : existing.role) as UserRole;
    if (!canChangeRole(actorRole, currentRole, nextRole)) {
      return NextResponse.json(
        { error: "المشرف الاداري ما يقدر يغيّر دور المالك" },
        { status: 403 },
      );
    }

    // Assignment first: it is additive, so a failure here leaves the role alone.
    let assigned = false;
    if (eventId && ASSIGNABLE_ROLES.includes(nextRole)) {
      const { error: assignError } = await supabase
        .from("event_assignments")
        .upsert({ event_id: eventId, member_email: email }, { onConflict: "event_id,member_email" });
      if (assignError) {
        return NextResponse.json({ error: "تعذّر إسناد الفعالية، ولم يتغيّر الدور" }, { status: 500 });
      }
      assigned = true;
    }

    const { error: writeError } = await supabase
      .from("profiles")
      .update({ role: nextRole })
      .eq("user_id", email);

    if (writeError) {
      return NextResponse.json(
        { error: assigned ? "تم إسناد الفعالية لكن تعذّر تغيير الدور" : "تعذر تحديث الدور" },
        { status: 500 },
      );
    }

    return NextResponse.json({ email, role: nextRole, assigned }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث الدور" }, { status: 500 });
  }
}
