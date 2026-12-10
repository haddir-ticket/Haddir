-- Haddir: a ticket QR that cannot be guessed, and a one-time gate scan.
-- PREPARED ONLY. Nothing here has been run. Run it in the Supabase SQL editor.
--
-- What changes:
--   * tickets gets qr_token (random, unguessable, one per ticket), entry_code
--     (ten digits for the gate's manual keypad), used_at and used_by.
--   * scan_ticket() checks a scanned code against the database, marks it used
--     once with the time and the account that scanned it, and refuses a second
--     scan or a ticket from another event.
--
-- The QR used to carry the booking number, and the manual code was a hash of
-- it, so anyone who knew or guessed a booking number could print a valid-looking
-- ticket. Both now come from random values stored in the row.

alter table public.tickets
  add column if not exists qr_token text,
  add column if not exists entry_code text,
  add column if not exists used_at timestamptz,
  add column if not exists used_by text;

-- Defaults so every ticket created from now on (approve_booking inserts without
-- these columns) gets both values. gen_random_uuid() is built in; no extension.
alter table public.tickets
  alter column qr_token set default replace(gen_random_uuid()::text, '-', '');
alter table public.tickets
  alter column entry_code set default lpad((
    (abs(('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::int::bigint) % 100000) * 100000
    + (abs(('x' || substr(replace(gen_random_uuid()::text, '-', ''), 9, 8))::bit(32)::int::bigint) % 100000)
  )::text, 10, '0');

-- Existing tickets: fill both, then make them required.
update public.tickets
   set qr_token = replace(gen_random_uuid()::text, '-', '')
 where qr_token is null or qr_token = '';
update public.tickets
   set entry_code = lpad((
     (abs(('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::int::bigint) % 100000) * 100000
     + (abs(('x' || substr(replace(gen_random_uuid()::text, '-', ''), 9, 8))::bit(32)::int::bigint) % 100000)
   )::text, 10, '0')
 where entry_code is null or entry_code = '';

alter table public.tickets alter column qr_token set not null;
alter table public.tickets alter column entry_code set not null;

create unique index if not exists tickets_qr_token_key on public.tickets (qr_token);
create unique index if not exists tickets_entry_code_key on public.tickets (entry_code);
create index if not exists tickets_used_at_idx on public.tickets (used_at);

-- Which member is assigned to which event. Covers every non-customer role:
-- organizer and event_supervisor (the gate), advertiser (their reports), and
-- admin_supervisor (for the record; admins keep full visibility anyway).
create table if not exists public.event_assignments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  member_email text not null,
  created_at timestamptz not null default now(),
  unique (event_id, member_email)
);

create index if not exists event_assignments_email_idx on public.event_assignments (lower(member_email));

-- If an earlier copy of this file was run, it created organizer_events; carry
-- its rows over and drop it. Nothing is lost.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'organizer_events'
  ) then
    insert into public.event_assignments (event_id, member_email)
    select event_id, organizer_email from public.organizer_events
    on conflict (event_id, member_email) do nothing;
    drop table public.organizer_events;
  end if;
end $$;

alter table public.event_assignments enable row level security;
revoke all on public.event_assignments from anon, authenticated;
grant select on public.event_assignments to authenticated;

drop policy if exists "members read their own assignments" on public.event_assignments;
create policy "members read their own assignments" on public.event_assignments
  for select to authenticated
  using (lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- One scan, one entry. The ticket row is locked before the used check, so two
-- gates scanning the same ticket at the same moment cannot both say "valid".
create or replace function public.scan_ticket(
  p_code text,
  p_event_id uuid,
  p_scanner text
) returns table (
  out_status text,
  out_ticket_no text,
  out_holder text,
  out_people int,
  out_tier text,
  out_event text,
  out_used_at timestamptz,
  out_used_by text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket public.tickets;
  v_booking public.bookings;
  v_tier text;
  v_event text;
  v_holder text;
  v_changed int;
  v_code text := btrim(coalesce(p_code, ''));
  v_scanner text := nullif(btrim(coalesce(p_scanner, '')), '');
begin
  if v_code = '' then
    return query select 'invalid'::text, null::text, null::text, null::int, null::text, null::text, null::timestamptz, null::text;
    return;
  end if;

  -- The QR carries "HD2.<token>"; a manual entry is the ten digits alone.
  if v_code like 'HD2.%' then
    v_code := substr(v_code, 5);
  end if;

  select t.* into v_ticket from public.tickets t where t.qr_token = lower(v_code) for update;
  if not found and v_code ~ '^[0-9]{10}$' then
    select t.* into v_ticket from public.tickets t where t.entry_code = v_code for update;
  end if;

  if not found then
    return query select 'invalid'::text, null::text, null::text, null::int, null::text, null::text, null::timestamptz, null::text;
    return;
  end if;

  select b.* into v_booking from public.bookings b where b.id = v_ticket.booking_id;
  if not found then
    return query select 'invalid'::text, v_ticket.ticket_no, null::text, null::int, null::text, null::text, null::timestamptz, null::text;
    return;
  end if;

  select tt.name into v_tier from public.ticket_tiers tt where tt.id = v_booking.tier_id;
  select e.title into v_event from public.events e where e.id = v_booking.event_id;

  -- The name on the account they signed in with, then the name typed on the
  -- booking if the profile has none.
  select nullif(btrim(pr.full_name), '') into v_holder
  from public.profiles pr
  where lower(pr.user_id) = lower(coalesce(v_booking.user_email, ''))
  limit 1;
  v_holder := coalesce(v_holder, nullif(btrim(v_booking.user_name), ''), 'زائر');

  if p_event_id is not null and v_booking.event_id is distinct from p_event_id then
    return query select 'other_event'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, null::timestamptz, null::text;
    return;
  end if;

  -- Owner and administrative supervisor may scan any event; an organizer or an
  -- event supervisor only the events the dashboard assigned to them.
  if p_event_id is not null
     and not exists (
       select 1 from public.profiles pr
       where lower(pr.user_id) = lower(coalesce(v_scanner, ''))
         and pr.role in ('owner', 'admin_supervisor')
     )
     and not exists (
       select 1 from public.event_assignments ea
       where ea.event_id = p_event_id
         and lower(ea.member_email) = lower(coalesce(v_scanner, ''))
     ) then
    return query select 'not_assigned'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, null::timestamptz, null::text;
    return;
  end if;

  if v_ticket.used_at is not null then
    return query select 'used'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, v_ticket.used_at, v_ticket.used_by;
    return;
  end if;

  update public.tickets
     set used_at = now(), used_by = coalesce(v_scanner, 'unknown'), status = 'used'
   where id = v_ticket.id and used_at is null;
  get diagnostics v_changed = row_count;

  if v_changed = 0 then
    select t.* into v_ticket from public.tickets t where t.id = v_ticket.id;
    return query select 'used'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, v_ticket.used_at, v_ticket.used_by;
    return;
  end if;

  return query select 'valid'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, now(), coalesce(v_scanner, 'unknown');
end;
$$;

-- Only the server calls this. Nobody signed in as a customer may scan.
revoke all on function public.scan_ticket(text, uuid, text) from public, anon, authenticated;
grant execute on function public.scan_ticket(text, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- فهارس البحث في جدول المستخدمين (الاسم/البريد/الهاتف، بحث جزئي)
-- بدونه يصير ilike '%...%' مسحاً كاملاً للجدول، وهذا يظهر مع كثرة الحسابات.
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm with schema extensions;

create index if not exists profiles_phone_trgm_idx
  on public.profiles using gin (phone gin_trgm_ops);
create index if not exists profiles_full_name_trgm_idx
  on public.profiles using gin (full_name gin_trgm_ops);
create index if not exists profiles_user_id_trgm_idx
  on public.profiles using gin (user_id gin_trgm_ops);
