import { randomInt } from "node:crypto";
import { auth } from "@/auth";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  const userEmail = session?.user?.email?.trim().toLowerCase();

  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "تعذر جلب بيانات الملف الشخصي" }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await supabase
    .from("profiles")
    .select("phone")
    .eq("user_id", userEmail)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: "تعذر جلب بيانات الملف الشخصي" }, { status: 500 });
  }

  return NextResponse.json({ phone: data?.phone ?? null });
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const session = await auth();
  const userEmail = session?.user?.email;
  const userName = session?.user?.name ?? "";

  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  const { eventId, tierId, quantity, phone } = body as Record<string, unknown>;
  if (
    typeof phone !== "string" ||
    !/^249[0-9]{9}$/.test(phone.trim()) ||
    typeof eventId !== "string" ||
    !uuidPattern.test(eventId) ||
    typeof tierId !== "string" ||
    !uuidPattern.test(tierId) ||
    !Number.isInteger(quantity) ||
    (quantity as number) < 1 ||
    (quantity as number) > 5
  ) {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id")
    .eq("id", eventId)
    .maybeSingle();

  if (eventError) {
    return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  }
  if (!event) {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  const { data: tier, error: tierError } = await supabase
    .from("ticket_tiers")
    .select("price")
    .eq("id", tierId)
    .eq("event_id", eventId)
    .maybeSingle();

  if (tierError) {
    return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  }
  if (!tier) {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  const total = Number(tier.price) * (quantity as number);
  if (!Number.isSafeInteger(total)) {
    return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  }

  const phoneValue = phone.trim();
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({
      user_id: userEmail.trim().toLowerCase(),
      phone: phoneValue,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });

  if (profileError) {
    return NextResponse.json({ error: "تعذر حفظ رقم الجوال في الملف الشخصي" }, { status: 500 });
  }

  const khartoumDate = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Khartoum",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const datePart = ["year", "month", "day"]
    .map((part) => khartoumDate.find((item) => item.type === part)?.value ?? "")
    .join("");

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bookingNo = `HDR-${datePart}-${randomInt(0, 10000).toString().padStart(4, "0")}`;
    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .insert({
        event_id: eventId,
        tier_id: tierId,
        quantity: quantity as number,
        total,
        user_email: userEmail,
        user_name: userName,
        phone: phoneValue,
        booking_no: bookingNo,
      })
      .select("id, booking_no")
      .single();

    if (!bookingError && booking) {
      return NextResponse.json({ id: booking.id, bookingNo: booking.booking_no }, { status: 201 });
    }
    if (bookingError?.code !== "23505") {
      return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "تعذر تأكيد الحجز، حاول مرة أخرى" }, { status: 500 });
}
