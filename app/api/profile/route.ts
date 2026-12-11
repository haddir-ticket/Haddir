import { auth } from "@/auth";
import { adminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";

/**
 * The signed-in person's own profile: the name the dashboard shows and the
 * phone number bookings and the gate use. It lives in the database, not in the
 * browser, so the number typed on the settings screen is the number the rest of
 * the app sees.
 */
type Profile = { name: string; phone: string };

/** Nine digits after +249; a leading 249 is accepted and stripped. */
function nationalPhone(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return null;
  const national = digits.startsWith("249") ? digits.slice(3) : digits;
  return /^[0-9]{9}$/.test(national) ? national : undefined;
}

function readRow(row: { full_name?: string | null; phone?: string | null } | null): Profile {
  const phone = String(row?.phone ?? "");
  return {
    name: String(row?.full_name ?? ""),
    // The screen shows a fixed +249, so it only needs the national part.
    phone: phone.startsWith("249") ? phone.slice(3) : phone,
  };
}

export async function GET() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });

  const supabase = adminClient();
  if (!supabase) return NextResponse.json({ error: "تعذر تحميل الملف الشخصي" }, { status: 500 });

  const { data, error } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .eq("user_id", email)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "تعذر تحميل الملف الشخصي" }, { status: 500 });

  return NextResponse.json(readRow(data), { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const payload = body && typeof body === "object" ? (body as { name?: unknown; phone?: unknown }) : {};

  const patch: { full_name?: string | null; phone?: string | null; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };

  if (payload.name !== undefined) {
    patch.full_name = String(payload.name).trim().replace(/\s+/g, " ").slice(0, 70) || null;
  }

  if (payload.phone !== undefined) {
    const national = nationalPhone(payload.phone);
    if (national === undefined) {
      return NextResponse.json({ error: "أدخل 9 أرقام بعد +249." }, { status: 400 });
    }
    patch.phone = national === null ? null : "249" + national;
  }

  const supabase = adminClient();
  if (!supabase) return NextResponse.json({ error: "تعذر حفظ الملف الشخصي" }, { status: 500 });

  const { data: updated, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("user_id", email)
    .select("full_name, phone")
    .maybeSingle();

  if (error) return NextResponse.json({ error: "تعذر حفظ الملف الشخصي" }, { status: 500 });

  // A row should already exist from sign-in; create it if the person got here
  // another way (an older session, or a sign-in before migration 16).
  if (!updated) {
    const { data: created, error: insertError } = await supabase
      .from("profiles")
      .insert({ user_id: email, full_name: patch.full_name ?? null, phone: patch.phone ?? null })
      .select("full_name, phone")
      .maybeSingle();
    if (insertError) return NextResponse.json({ error: "تعذر حفظ الملف الشخصي" }, { status: 500 });
    return NextResponse.json(readRow(created), { headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json(readRow(updated), { headers: { "Cache-Control": "no-store" } });
}
