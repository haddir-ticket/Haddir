import { auth } from "@/auth";
import { adminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";

/** A per-person answer: the status of one booking the caller owns. */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!email) return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401, headers: NO_STORE });

  const bookingNo = (new URL(request.url).searchParams.get("bookingNo") ?? "").trim();
  if (!bookingNo || bookingNo.length > 64) {
    return NextResponse.json({ error: "رقم حجز غير صالح" }, { status: 400, headers: NO_STORE });
  }

  const supabase = adminClient();
  if (!supabase) return NextResponse.json({ error: "تعذر الاتصال بقاعدة البيانات" }, { status: 500, headers: NO_STORE });

  // Scoped to the caller's own email, so a guessed booking number answers nothing.
  const { data, error } = await supabase
    .from("bookings")
    .select("status")
    .eq("booking_no", bookingNo)
    .ilike("user_email", email)
    .maybeSingle();

  if (error) return NextResponse.json({ error: "تعذر قراءة حالة الحجز" }, { status: 500, headers: NO_STORE });
  return NextResponse.json({ status: data?.status ?? null }, { headers: NO_STORE });
}
