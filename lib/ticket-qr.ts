/**
 * The QR on a ticket carries a random token stored on the ticket row, not the
 * booking number: a booking number can be guessed, a token cannot. The gate
 * keypad uses a separate ten-digit code, also stored on the row.
 */
export const TICKET_QR_PREFIX = "HD2.";

export function ticketQrPayload(token: string): string {
  return TICKET_QR_PREFIX + token;
}

/** Accepts the full payload or a bare token; returns the token, or null. */
export function parseTicketQr(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  const token = text.startsWith(TICKET_QR_PREFIX) ? text.slice(TICKET_QR_PREFIX.length) : text;
  return /^[0-9a-f]{32}$/i.test(token) ? token.toLowerCase() : null;
}

/** The manual gate code: ten digits, spaces and dashes ignored. */
export function parseEntryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/\D/g, "");
  return /^[0-9]{10}$/.test(digits) ? digits : null;
}

export function formatEntryCode(code: string): string {
  const digits = code.replace(/\D/g, "");
  if (digits.length !== 10) return code;
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
}
