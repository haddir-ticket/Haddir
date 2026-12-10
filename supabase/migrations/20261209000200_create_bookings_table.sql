create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id),
  tier_id uuid references public.ticket_tiers(id),
  quantity int not null check (quantity between 1 and 5),
  total int not null,
  status text not null default 'pending',
  created_at timestamptz default now()
);

alter table public.bookings enable row level security;

revoke all on public.bookings from anon, authenticated;
grant all on public.bookings to service_role;
