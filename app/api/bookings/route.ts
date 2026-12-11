import { randomInt, randomUUID } from "node:crypto";
import { auth } from "@/auth";
import { sendApprovedBookingConfirmation } from "@/lib/booking-confirmation";
import { adminClient } from "@/lib/supabase-admin";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  const userEmail = session?.user?.email?.trim().toLowerCase();

  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  const supabase = adminClient();
  if (!supabase) {
    return NextResponse.json({ error: "تعذر جلب بيانات الملف الشخصي" }, { status: 500 });
  }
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
const maxReceiptSize = 5 * 1024 * 1024;
const receiptTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["application/pdf", "pdf"],
]);

function hasValidFileSignature(bytes: Uint8Array, mimeType: string) {
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (mimeType === "image/webp") return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (mimeType === "application/pdf") return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  return false;
}

export async function POST(request: Request) {
  const session = await auth();
  const userEmail = session?.user?.email;
  const userName = session?.user?.name ?? "";

  if (!userEmail) {
    return NextResponse.json({ error: "يرجى تسجيل الدخول بحساب قوقل" }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "بيانات الحجز غير صالحة" }, { status: 400 });
  }

  const eventId = form.get("eventId");
  const tierId = form.get("tierId");
  const paymentMethodId = form.get("paymentMethodId");
  const quantityValue = form.get("quantity");
  const phone = form.get("phone");
  const receipt = form.get("receipt");

  const quantity = typeof quantityValue === "string" ? Number(quantityValue) : NaN;
  if (
    typeof phone !== "string" ||
    !/^249[0-9]{9}$/.test(phone.trim()) ||
    typeof eventId !== "string" ||
    !uuidPattern.test(eventId) ||
    typeof tierId !== "string" ||
    !uuidPattern.test(tierId) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 5
  ) {
    return NextResponse.json({ error: "بيانات الحجز غير صالحة" }, { status: 400 });
  }

  const supabase = adminClient();
  if (!supabase) {
    return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id")
    .eq("id", eventId)
    .maybeSingle();
  if (eventError) return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  if (!event) return NextResponse.json({ error: "الفعالية غير موجودة" }, { status: 400 });

  const { data: tier, error: tierError } = await supabase
    .from("ticket_tiers")
    .select("id, price")
    .eq("id", tierId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (tierError) return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
  if (!tier) return NextResponse.json({ error: "الفئة غير موجودة" }, { status: 400 });

  // A free tier costs nothing, so there is nothing to transfer and nothing to
  // review: no payment method, no receipt, and the booking is approved in the
  // same request so the ticket exists the moment the person finishes.
  const tierPrice = Number(tier.price);
  const isFree = !Number.isFinite(tierPrice) || tierPrice * quantity === 0;

  let paymentMethodIdValue: string | null = null;
  if (!isFree) {
    if (typeof paymentMethodId !== "string" || !uuidPattern.test(paymentMethodId)) {
      return NextResponse.json({ error: "بيانات الحجز أو الإيصال غير صالحة" }, { status: 400 });
    }
    const { data: paymentMethod, error: paymentError } = await supabase
      .from("payment_methods")
      .select("id")
      .eq("id", paymentMethodId)
      .eq("event_id", eventId)
      .maybeSingle();
    if (paymentError) return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
    if (!paymentMethod) return NextResponse.json({ error: "طريقة الدفع غير صالحة" }, { status: 400 });
    paymentMethodIdValue = paymentMethodId;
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

  let receiptPath: string | null = null;
  if (!isFree) {
    if (!(receipt instanceof File)) {
      return NextResponse.json({ error: "بيانات الحجز أو الإيصال غير صالحة" }, { status: 400 });
    }
    const extension = receiptTypes.get(receipt.type);
    if (!extension || receipt.size <= 0 || receipt.size > maxReceiptSize) {
      return NextResponse.json({ error: "الإيصال يجب أن يكون صورة JPG أو PNG أو WEBP أو ملف PDF بحجم لا يتجاوز 5 ميجابايت" }, { status: 400 });
    }
    const bytes = new Uint8Array(await receipt.arrayBuffer());
    if (!hasValidFileSignature(bytes, receipt.type)) {
      return NextResponse.json({ error: "نوع ملف الإيصال لا يطابق محتواه" }, { status: 400 });
    }
    receiptPath = `${randomUUID()}/receipt.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("booking-receipts")
      .upload(receiptPath, bytes, { contentType: receipt.type, upsert: false });
    if (uploadError) {
      return NextResponse.json({ error: "تعذر رفع إيصال الدفع، حاول مرة أخرى" }, { status: 500 });
    }
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bookingNo = `HDR-${datePart}-${randomInt(0, 10000).toString().padStart(4, "0")}`;
    // One statement reserves stock, checks capacity and writes the booking.
    const { data, error } = await supabase.rpc("reserve_booking", {
      p_event_id: eventId,
      p_tier_id: tierId,
      p_payment_method_id: paymentMethodIdValue,
      p_quantity: quantity,
      p_user_email: userEmail.trim().toLowerCase(),
      p_user_name: userName,
      p_phone: phoneValue,
      p_booking_no: bookingNo,
      p_receipt_url: receiptPath,
    });

    if (!error) {
      const row = (Array.isArray(data) ? data[0] : data) as { out_booking_id?: string; out_booking_no?: string } | null;
      if (row?.out_booking_id && row.out_booking_no) {
        if (!isFree) {
          return NextResponse.json({ id: row.out_booking_id, bookingNo: row.out_booking_no }, { status: 201 });
        }
        // Free: approve in the same request, which writes the ticket and the
        // notification together. approve_free_booking is the server's own
        // approval: it refuses anything whose total is not zero, and it is the
        // only approval that needs no reviewer, because no person reviews a
        // booking that costs nothing.
        const { data: approved, error: approveError } = await supabase.rpc("approve_free_booking", { p_booking_id: row.out_booking_id });
        const approvedRow = (Array.isArray(approved) ? approved[0] : approved) as { out_ticket_no?: string } | null;
        const ticketNo = typeof approvedRow?.out_ticket_no === "string" ? approvedRow.out_ticket_no : null;
        if (approveError || !ticketNo) {
          // A booking that could not be approved must not stay pending holding
          // stock with no ticket, so it is removed and the caller is told the
          // truth instead of being shown a success dialog.
          console.error("free booking approval:", approveError?.message ?? "no ticket returned");
          const { error: undoError } = await supabase.from("bookings").delete().eq("id", row.out_booking_id);
          if (undoError) console.error("free booking rollback:", undoError.message);
          return NextResponse.json({ error: "تعذر تأكيد الحجز، حاول مرة أخرى" }, { status: 500 });
        }
        await sendApprovedBookingConfirmation(supabase, row.out_booking_id);
        return NextResponse.json({
          id: row.out_booking_id,
          bookingNo: row.out_booking_no,
          ticketNo,
          free: true,
        }, { status: 201 });
      }
    }

    const dropReceipt = async () => {
      if (receiptPath) await supabase.storage.from("booking-receipts").remove([receiptPath]);
    };
    if (error?.code === "HDR01") {
      await dropReceipt();
      return NextResponse.json({ error: "نفدت تذاكر هذه الفئة. جرّب فئة أخرى أو فعالية تانية." }, { status: 409 });
    }
    if (error?.code === "HDR02") {
      await dropReceipt();
      return NextResponse.json({ error: "الفئة غير موجودة" }, { status: 400 });
    }
    if (error?.code !== "23505") {
      await dropReceipt();
      return NextResponse.json({ error: "تعذر تأكيد الحجز" }, { status: 500 });
    }
  }

  if (receiptPath) await supabase.storage.from("booking-receipts").remove([receiptPath]);
  return NextResponse.json({ error: "تعذر تأكيد الحجز، حاول مرة أخرى" }, { status: 500 });
}
