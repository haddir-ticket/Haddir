import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });
  }

  const { eventId, tierId, quantity } = body as Record<string, unknown>;
  if (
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

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .insert({
      event_id: eventId,
      tier_id: tierId,
      quantity: quantity as number,
      total,
    })
    .select("id")
    .single();

  if (bookingError || !booking) {
    return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  }

  return NextResponse.json({ id: booking.id }, { status: 201 });
}
