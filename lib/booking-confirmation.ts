import type { SupabaseClient } from "@supabase/supabase-js";

import { sendBookingConfirmation } from "@/lib/email";
import { eventMomentAt } from "@/lib/format";
import { sendPushToEmails } from "@/lib/push";
import { eventStartMs, signTicketToken, ticketLinkExpiry } from "@/lib/ticket-link";

type BookingRow = {
  id: string;
  booking_no: string | null;
  quantity: number | null;
  total: number | null;
  user_email: string | null;
  user_name: string | null;
  events: { title?: string; start_date?: string; start_time?: string; city?: string; venue?: string } | null;
  ticket_tiers: { name?: string } | null;
};

/**
 * The one message an approved booking sends: the confirmation email with the
 * ticket link, and the phone notification that points at the same link.
 *
 * It lives here so the admin approval and the free-booking auto approval send
 * the same thing. Both call it after the approval is committed, so it is best
 * effort: a mail or push failure is logged and never undoes the approval.
 */
export async function sendApprovedBookingConfirmation(supabase: SupabaseClient, bookingId: string): Promise<void> {
  try {
    const { data, error } = await supabase
      .from("bookings")
      .select("id, booking_no, quantity, total, user_email, user_name, events(title, start_date, start_time, city, venue), ticket_tiers(name)")
      .eq("id", bookingId)
      .maybeSingle();
    if (error) {
      console.error("booking confirmation lookup:", error.message);
      return;
    }
    const booking = data as BookingRow | null;
    const recipient = typeof booking?.user_email === "string" ? booking.user_email.trim() : "";
    if (!booking || !recipient) return;

    const event = booking.events ?? null;
    const startMs = eventStartMs(event?.start_date, event?.start_time);
    const token = signTicketToken(String(booking.id), ticketLinkExpiry(startMs));
    const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://haddir.net").replace(/\/$/, "");
    const when = startMs ? eventMomentAt(startMs) : "";
    const result = await sendBookingConfirmation({
      to: recipient,
      customerName: booking.user_name ?? null,
      eventTitle: event?.title ?? "فعالية",
      when,
      place: [event?.venue, event?.city].filter(Boolean).join(" · "),
      tier: booking.ticket_tiers?.name ?? "تذكرة",
      quantity: Number(booking.quantity ?? 1),
      total: booking.total === null || booking.total === undefined ? null : Number(booking.total),
      bookingNo: booking.booking_no ?? null,
      link: site + "/t/" + token,
    });
    if (!result.ok) console.error("booking confirmation email:", result.error);

    try {
      await sendPushToEmails([recipient], {
        title: "تم اعتماد حجزك",
        body: (event?.title ?? "فعاليتك") + " — تذكرتك جاهزة",
        url: "/t/" + token,
      });
    } catch (pushError) {
      console.error("booking approval push:", pushError);
    }
  } catch (mailError) {
    console.error("booking confirmation email:", mailError);
  }
}
