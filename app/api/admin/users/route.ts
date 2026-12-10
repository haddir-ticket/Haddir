import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { getCurrentUserRole } from "@/lib/admin-authorization";
import { canChangeRole, canUseDashboard, isUserRole, type UserRole } from "@/lib/roles";

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET() {
  const actorRole = await getCurrentUserRole();
  if (!canUseDashboard(actorRole)) {
    return NextResponse.json({ error: "ما عندك صلاحية" }, { status: 403 });
  }

  try {
    const supabase = getAdminSupabase();
    const { data, error } = await supabase
      .from("profiles")
      .select("user_id, role, phone, full_name")
      .order("user_id", { ascending: true });

    if (error) throw error;

    // profiles.full_name is the source of truth once it is filled. Before that
    // the only stored name is the one a person typed on a booking, so use the
    // most recent one per email as a fallback.
    const { data: bookingRows } = await supabase
      .from("bookings")
      .select("user_email, user_name, created_at")
      .order("created_at", { ascending: false });

    const nameByEmail = new Map<string, string>();
    for (const row of bookingRows ?? []) {
      const email = String(row.user_email ?? "").trim().toLowerCase();
      const name = String(row.user_name ?? "").trim();
      if (email && name && !nameByEmail.has(email)) nameByEmail.set(email, name);
    }

    const users = (data ?? []).map((row) => {
      const email = String(row.user_id ?? "");
      const storedName = String(row.full_name ?? "").trim();
      return {
        email,
        name: storedName || nameByEmail.get(email.trim().toLowerCase()) || null,
        role: (row.role === "admin" ? "owner" : row.role) as UserRole,
        phone: row.phone ?? null,
      };
    });

    return NextResponse.json(
      { users, actorRole },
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

  let body: { email?: unknown; role?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; role?: unknown };
  } catch {
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const nextRole = body.role;
  if (!email || !isUserRole(nextRole)) {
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

    const { error: writeError } = await supabase
      .from("profiles")
      .update({ role: nextRole })
      .eq("user_id", email);

    if (writeError) throw writeError;

    return NextResponse.json({ email, role: nextRole }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث الدور" }, { status: 500 });
  }
}
