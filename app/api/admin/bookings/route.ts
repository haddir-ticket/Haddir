import { isCurrentUserAdmin } from "@/lib/admin-authorization";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function isAdmin() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  const allowed = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(email && allowed.includes(email));
}

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing server-side Supabase configuration.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Khartoum",
  }).format(new Date(value));
}

export async function GET() {
  if (!(await isCurrentUserAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const supabase = getAdminSupabase();
    const { data, error } = await supabase
      .from("bookings")
      .select("id, booking_no, quantity, total, status, created_at, user_email, user_name, phone, receipt_url, events(title), ticket_tiers(name), payment_methods(bank, beneficiary, account)")
      .order("created_at", { ascending: false });
    if (error) throw error;

    const bookings = await Promise.all((data ?? []).map(async (row) => {
      let receiptUrl: string | null = null;
      if (row.receipt_url) {
        const { data: signed, error: signedError } = await supabase.storage
          .from("booking-receipts")
          .createSignedUrl(row.receipt_url, 60 * 10);
        if (signedError) throw signedError;
        receiptUrl = signed.signedUrl;
      }
      const name = row.user_name?.trim() || row.user_email || "عميل";
      return {
        dbId: row.id,
        id: row.booking_no || row.id,
        ticket: row.booking_no || row.id.slice(0, 8),
        event: (row.events as { title?: string } | null)?.title || "فعالية محذوفة",
        category: (row.ticket_tiers as { name?: string } | null)?.name || "تذكرة",
        count: row.quantity,
        amount: row.total,
        receiptAmount: row.total,
        receiptTime: row.created_at ? formatDate(row.created_at) : "—",
        bookedAt: row.created_at ? formatDate(row.created_at) : "—",
        sortAt: row.created_at || "",
        name,
        email: row.user_email || "—",
        initials: name.split(/\s+/).slice(0, 2).map((part: string) => part[0]).join(""),
        paymentMethod: row.payment_methods || null,
        receiptUrl,
        status: row.status === "approved" ? "confirmed" : row.status === "rejected" ? "unconfirmed" : "pending",
      };
    }));
    return NextResponse.json(bookings, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to load bookings" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { id, status } = body as Record<string, unknown>;
  if (typeof id !== "string" || !uuidPattern.test(id) || !["approved", "rejected"].includes(String(status))) {
    return NextResponse.json({ error: "Invalid booking status" }, { status: 400 });
  }
  try {
    const { data, error } = await getAdminSupabase()
      .from("bookings")
      .update({ status })
      .eq("id", id)
      .select("id, status")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Failed to update booking" }, { status: 500 });
  }
}
