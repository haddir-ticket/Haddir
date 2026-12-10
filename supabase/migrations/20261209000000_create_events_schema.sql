-- Haddir events catalog
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  title text not null,
  category text not null,
  image text,
  city text not null,
  venue text not null,
  map_url text,
  start_date date not null,
  end_date date,
  start_time time not null,
  end_time time,
  is_ongoing boolean not null default false,
  about text,
  featured boolean not null default false
);

create table if not exists public.ticket_tiers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  price numeric not null default 0,
  ticket_count integer,
  position integer not null default 0
);

create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  bank text not null,
  beneficiary text not null,
  account text not null,
  position integer not null default 0
);

create index if not exists ticket_tiers_event_id_idx on public.ticket_tiers(event_id);
create index if not exists payment_methods_event_id_idx on public.payment_methods(event_id);
create index if not exists events_start_date_idx on public.events(start_date);
create index if not exists events_featured_idx on public.events(featured);

alter table public.events enable row level security;
alter table public.ticket_tiers enable row level security;
alter table public.payment_methods enable row level security;

drop policy if exists "anon can read events" on public.events;
create policy "anon can read events" on public.events for select to anon using (true);
drop policy if exists "service role manages events" on public.events;
create policy "service role manages events" on public.events for all to service_role using (true) with check (true);

drop policy if exists "anon can read ticket tiers" on public.ticket_tiers;
create policy "anon can read ticket tiers" on public.ticket_tiers for select to anon using (true);
drop policy if exists "service role manages ticket tiers" on public.ticket_tiers;
create policy "service role manages ticket tiers" on public.ticket_tiers for all to service_role using (true) with check (true);

drop policy if exists "anon can read payment methods" on public.payment_methods;
create policy "anon can read payment methods" on public.payment_methods for select to anon using (true);
drop policy if exists "service role manages payment methods" on public.payment_methods;
create policy "service role manages payment methods" on public.payment_methods for all to service_role using (true) with check (true);

revoke all on public.events, public.ticket_tiers, public.payment_methods from anon, authenticated;
grant select on public.events, public.ticket_tiers, public.payment_methods to anon;
grant all on public.events, public.ticket_tiers, public.payment_methods to service_role;
