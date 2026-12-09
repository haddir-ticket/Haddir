alter table public.bookings
  add column user_email text,
  add column user_name text,
  add column phone text,
  add column booking_no text;

create unique index bookings_booking_no_key
  on public.bookings (booking_no);