import { createClient } from "@supabase/supabase-js";
import TicketLinkView, { type TicketLinkData } from "@/components/TicketLinkView";
import { ticketQrPayload } from "@/lib/ticket-qr";
import { verifyTicketToken } from "@/lib/ticket-link";

export const dynamic = "force-dynamic";

type EventRow = { title?: string; start_date?: string; start_time?: string; city?: string; venue?: string } | null;
type TicketRow = { ticket_no: string; status: string; qr_token: string | null; entry_code: string | null; used_at: string | null };

function formatDate(value?: string, time?: string) {
  if (!value) return "";
  const parsed = new Date(value + "T" + (time || "00:00").slice(0, 5) + ":00+02:00");
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("ar-SD-u-nu-latn", {
    weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Khartoum",
  }).format(parsed);
}

/**
 * Opens one booking's ticket from a signed link in the confirmation email.
 * No session, no email in the URL: the token carries only the booking id and an
 * expiry, so a forwarded link can show nothing beyond this one booking.
 */
export default async function TicketLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const verified = verifyTicketToken(token);
  if (!verified) return <TicketLinkView data={{ state: "invalid" }} />;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return <TicketLinkView data={{ state: "unavailable" }} />;

  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, booking_no, quantity, total, status, user_name, user_email, events(title, start_date, start_time, city, venue), ticket_tiers(name)")
    .eq("id", verified.bookingId)
    .maybeSingle();

  if (!booking || String(booking.status) !== "approved") return <TicketLinkView data={{ state: "unavailable" }} />;

  const { data: tickets } = await supabase
    .from("tickets")
    .select("ticket_no, status, qr_token, entry_code, used_at")
    .eq("booking_id", verified.bookingId)
    .order("created_at", { ascending: true });

  const event = (booking.events as EventRow) ?? null;
  const rows = (tickets ?? []) as TicketRow[];
  const data: TicketLinkData = {
    state: "ok",
    eventTitle: event?.title ?? "فعالية",
    when: formatDate(event?.start_date, event?.start_time),
    place: [event?.venue, event?.city].filter(Boolean).join(" · "),
    bookingNo: booking.booking_no ?? "",
    holder: booking.user_name || booking.user_email || "",
    tier: (booking.ticket_tiers as { name?: string } | null)?.name ?? "تذكرة",
    quantity: Number(booking.quantity ?? 1),
    tickets: rows.map((ticket) => ({
      ticketNo: ticket.ticket_no,
      qr: ticket.qr_token ? ticketQrPayload(ticket.qr_token) : ticket.ticket_no,
      code: ticket.entry_code ?? "",
      used: Boolean(ticket.used_at) || ticket.status === "used",
    })),
  };
  return <TicketLinkView data={data} />;
}
