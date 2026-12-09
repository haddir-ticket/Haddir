alter table public.bookings
  add column if not exists receipt_url text,
  add column if not exists payment_method_id uuid;

alter table public.bookings
  drop constraint if exists bookings_status_check;

update public.bookings
set status = case status
  when 'confirmed' then 'approved'
  when 'unconfirmed' then 'rejected'
  else status
end
where status in ('confirmed', 'unconfirmed');

alter table public.bookings
  alter column status set default 'pending',
  add constraint bookings_status_check
    check (status in ('pending', 'approved', 'rejected'));

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'bookings_payment_method_id_fkey'
      and conrelid = 'public.bookings'::regclass
  ) then
    alter table public.bookings
      add constraint bookings_payment_method_id_fkey
      foreign key (payment_method_id)
      references public.payment_methods(id)
      on delete set null;
  end if;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'booking-receipts',
  'booking-receipts',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

revoke all on public.bookings from anon, authenticated;
grant all on public.bookings to service_role;
