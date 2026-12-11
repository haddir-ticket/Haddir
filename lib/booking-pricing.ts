/**
 * What a booking costs, and whether it is free.
 *
 * The booking route used to decide this inline, which meant the one rule that
 * matters most (a zero-total booking skips payment and is approved at once, a
 * paid one does not) could only be checked by booking a real event. It lives
 * here so a test can hold it still.
 *
 * The price arrives from PostgREST, so it can be a number or a numeric string,
 * and it can be missing. Anything that does not produce a finite total is
 * treated as free, which is the behaviour the route has always had: a tier with
 * no usable price cannot be charged for, and refusing the booking outright
 * would be worse than letting the organiser see it.
 */
export function bookingTotal(tierPrice: unknown, quantity: number): number {
  const price = typeof tierPrice === "number" ? tierPrice : Number(tierPrice);
  return price * quantity;
}

export function isFreeBooking(tierPrice: unknown, quantity: number): boolean {
  const total = bookingTotal(tierPrice, quantity);
  return !Number.isFinite(total) || total === 0;
}
