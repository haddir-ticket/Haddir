import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The ticket link in the confirmation email is signed, not a session: the token
 * carries one booking id and an expiry, and the signature is the only thing that
 * makes it valid. Nothing else is inside it, so a forwarded email cannot reach
 * another booking.
 */
function secret(): string {
  const value = process.env.TICKET_LINK_SECRET || process.env.AUTH_SECRET || "";
  if (!value) throw new Error("Missing TICKET_LINK_SECRET or AUTH_SECRET");
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function signTicketToken(bookingId: string, expiresAtSeconds: number): string {
  const payload = Buffer.from(bookingId + "." + expiresAtSeconds, "utf8").toString("base64url");
  return payload + "." + sign(payload);
}

export function verifyTicketToken(token: string): { bookingId: string; expiresAt: number } | null {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  const decoded = Buffer.from(payload, "base64url").toString("utf8");
  const dot = decoded.lastIndexOf(".");
  if (dot < 1) return null;
  const bookingId = decoded.slice(0, dot);
  const expiresAt = Number(decoded.slice(dot + 1));
  if (!bookingId || !Number.isFinite(expiresAt)) return null;
  if (Date.now() > expiresAt * 1000) return null;

  return { bookingId, expiresAt };
}

/**
 * Long enough that the link cannot die before the event, and never shorter than
 * a month so an email sent weeks early still works.
 */
export function ticketLinkExpiry(eventStartMs: number | null): number {
  const month = Date.now() + 30 * 24 * 60 * 60 * 1000;
  const afterEvent = eventStartMs ? eventStartMs + 7 * 24 * 60 * 60 * 1000 : 0;
  return Math.floor(Math.max(month, afterEvent) / 1000);
}

/** Event start as an instant. Sudan is UTC+2 all year, no daylight saving. */
export function eventStartMs(date?: string | null, time?: string | null): number | null {
  if (!date) return null;
  const clock = (time || "00:00").slice(0, 5);
  const parsed = new Date(date + "T" + clock + ":00+02:00");
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}
