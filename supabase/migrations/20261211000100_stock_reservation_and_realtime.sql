-- Haddir: atomic ticket stock, transactional approval, and realtime read access.
-- PREPARED ONLY. Nothing here has been run. Run it in the Supabase SQL editor.
--
-- Assumptions it relies on (already true in the live database, not created here):
--   * public.tickets(booking_id unique, ticket_no, user_email, status)
--   * public.notifications(booking_id, kind, unique(booking_id, kind), title, body, ticket_no, user_email)
--   * public.bookings.payment_method_id, receipt_url, booking_no (unique)
--   * public.ticket_tiers.ticket_count is the tier capacity; null means unlimited.

-- 1. Stock is counted per tier and status, so it needs an index.
create index if not exists bookings_tier_id_status_idx
  on public.bookings (tier_id, status);

-- 2. Reserve stock and write the booking in one statement.
--    The tier row is locked, so two concurrent buyers for the same tier queue up
--    instead of both passing the capacity check. The total is computed from the
--    stored price, never from the browser.
create or replace function public.reserve_booking(
  p_event_id uuid,
  p_tier_id uuid,
  p_payment_method_id uuid,
  p_quantity int,
  p_user_email text,
  p_user_name text,
  p_phone text,
  p_booking_no text,
  p_receipt_url text
) returns table (out_booking_id uuid, out_booking_no text, out_total int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price numeric;
  v_capacity int;
  v_reserved int;
  v_total int;
  v_booking_id uuid;
begin
  if p_quantity is null or p_quantity < 1 or p_quantity > 5 then
    raise exception 'عدد التذاكر غير صالح' using errcode = 'HDR03';
  end if;

  select t.price, t.ticket_count into v_price, v_capacity
  from public.ticket_tiers t
  where t.id = p_tier_id and t.event_id = p_event_id
  for update;

  if not found then
    raise exception 'الفئة غير موجودة' using errcode = 'HDR02';
  end if;

  v_total := round(v_price * p_quantity)::int;
  if v_total is null or v_total < 0 then
    raise exception 'تعذر حساب الإجمالي' using errcode = 'HDR04';
  end if;

  -- Pending holds stock until it is rejected, so the review queue cannot oversell.
  select coalesce(sum(b.quantity), 0) into v_reserved
  from public.bookings b
  where b.tier_id = p_tier_id and b.status in ('pending', 'approved');

  if v_capacity is not null and v_reserved + p_quantity > v_capacity then
    raise exception 'نفدت تذاكر هذه الفئة' using errcode = 'HDR01';
  end if;

  insert into public.bookings (
    event_id, tier_id, payment_method_id, quantity, total,
    user_email, user_name, phone, booking_no, receipt_url
  ) values (
    p_event_id, p_tier_id, p_payment_method_id, p_quantity, v_total,
    lower(p_user_email), p_user_name, p_phone, p_booking_no, p_receipt_url
  ) returning id into v_booking_id;

  return query select v_booking_id, p_booking_no, v_total;
end;
$$;

revoke all on function public.reserve_booking(uuid, uuid, uuid, int, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_booking(uuid, uuid, uuid, int, text, text, text, text, text) to service_role;

-- 3. Approve in one transaction: status, ticket and notification land together
--    or not at all. Same for reject, which also drops the ticket so a rejected
--    booking cannot keep a valid ticket.
create or replace function public.approve_booking(p_booking_id uuid)
returns table (out_booking_id uuid, out_ticket_no text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  v_capacity int;
  v_reserved int;
  v_ticket_no text;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'الحجز غير موجود' using errcode = 'HDR05';
  end if;

  v_ticket_no := 'TKT-' || regexp_replace(coalesce(v_booking.booking_no, left(v_booking.id::text, 8)), '^HDR-', '');

  if v_booking.status = 'approved' then
    select coalesce(t.ticket_no, v_ticket_no) into v_ticket_no
    from public.tickets t where t.booking_id = v_booking.id;
    return query select v_booking.id, v_ticket_no;
    return;
  end if;

  -- Safety net: pending already holds its stock, so this only fires if capacity
  -- was lowered after the booking was made.
  if v_booking.tier_id is not null then
    select tt.ticket_count into v_capacity
    from public.ticket_tiers tt where tt.id = v_booking.tier_id for update;

    select coalesce(sum(b.quantity), 0) into v_reserved
    from public.bookings b
    where b.tier_id = v_booking.tier_id and b.status = 'approved' and b.id <> v_booking.id;

    if v_capacity is not null and v_reserved + v_booking.quantity > v_capacity then
      raise exception 'نفدت تذاكر هذه الفئة' using errcode = 'HDR01';
    end if;
  end if;

  update public.bookings set status = 'approved' where id = v_booking.id;

  insert into public.tickets (booking_id, ticket_no, user_email, status)
  values (v_booking.id, v_ticket_no, lower(coalesce(v_booking.user_email, '')), 'valid')
  on conflict (booking_id) do update
    set ticket_no = excluded.ticket_no,
        user_email = excluded.user_email,
        status = 'valid';

  insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no)
  values (
    lower(coalesce(v_booking.user_email, '')), v_booking.id, 'accepted',
    'تم قبول الحجز', 'تم تأكيد حجزك بنجاح. تذكرتك جاهزة في تذاكري.', v_ticket_no
  )
  on conflict (booking_id, kind) do update
    set title = excluded.title,
        body = excluded.body,
        ticket_no = excluded.ticket_no;

  return query select v_booking.id, v_ticket_no;
end;
$$;

create or replace function public.reject_booking(p_booking_id uuid)
returns table (out_booking_id uuid, out_status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'الحجز غير موجود' using errcode = 'HDR05';
  end if;

  update public.bookings set status = 'rejected' where id = v_booking.id;

  delete from public.tickets where booking_id = v_booking.id;

  insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no)
  values (
    lower(coalesce(v_booking.user_email, '')), v_booking.id, 'rejected',
    'تم رفض الحجز', 'تعذّر تأكيد الحجز. راجع إيصال الدفع أو تواصل مع المنظّم.',
    coalesce(v_booking.booking_no, left(v_booking.id::text, 8))
  )
  on conflict (booking_id, kind) do update
    set title = excluded.title,
        body = excluded.body,
        ticket_no = excluded.ticket_no;

  return query select v_booking.id, 'rejected'::text;
end;
$$;

revoke all on function public.approve_booking(uuid) from public, anon, authenticated;
revoke all on function public.reject_booking(uuid) from public, anon, authenticated;
grant execute on function public.approve_booking(uuid) to service_role;
grant execute on function public.reject_booking(uuid) to service_role;

-- 4. Realtime read access for the signed-in dashboard.
--    postgres_changes only delivers a row when the client may select it, so the
--    socket needs a Supabase identity (see /api/realtime-token) plus these
--    grants and policies. anon gets nothing: the anon key is public in the
--    browser bundle, so an anon grant would stream every booking to anyone.

-- profiles.user_id holds the user's email, lowercased (every write in the app
-- uses the Google email; see lib/user-role.ts and app/api/bookings/route.ts).
-- The second branch also matches a Supabase auth uuid, so the lookup survives
-- either key shape instead of silently returning 'customer'.
create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.role from public.profiles p
      where lower(p.user_id) = lower(coalesce(auth.jwt() ->> 'email', ''))
      limit 1),
    (select p.role from public.profiles p
      where p.user_id = coalesce(auth.jwt() ->> 'sub', '')
      limit 1),
    'customer'
  )
$$;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated, service_role;

grant select on public.bookings to authenticated;

drop policy if exists "dashboard roles read bookings" on public.bookings;
create policy "dashboard roles read bookings" on public.bookings
  for select to authenticated
  using (public.current_app_role() in ('owner', 'admin_supervisor', 'event_supervisor', 'admin'));

alter table public.tickets enable row level security;
grant select on public.tickets to authenticated;

drop policy if exists "customers read their own tickets" on public.tickets;
create policy "customers read their own tickets" on public.tickets
  for select to authenticated
  using (lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "dashboard roles read tickets" on public.tickets;
create policy "dashboard roles read tickets" on public.tickets
  for select to authenticated
  using (public.current_app_role() in ('owner', 'admin_supervisor', 'event_supervisor', 'admin'));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bookings'
  ) then
    alter publication supabase_realtime add table public.bookings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tickets'
  ) then
    alter publication supabase_realtime add table public.tickets;
  end if;
end $$;

-- 5. Replace an event's tiers and payment methods in one transaction each.
--    The old save path deleted stale tiers, then updated and inserted the rest as
--    separate statements. Any failure in the middle left the event with fewer
--    tiers than it had, and the public page renders whatever rows exist, so a
--    tier disappeared from the event page. Existing ids are kept so bookings
--    that point at a tier keep pointing at it.
create or replace function public.replace_event_tiers(p_event_id uuid, p_tiers jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_keep uuid[];
begin
  select coalesce(
    array_agg((t->>'id')::uuid) filter (where (t->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
    '{}'::uuid[]
  ) into v_keep
  from jsonb_array_elements(coalesce(p_tiers, '[]'::jsonb)) as t;

  delete from public.ticket_tiers
  where event_id = p_event_id and not (id = any(v_keep));

  insert into public.ticket_tiers (id, event_id, name, price, ticket_count, position)
  select
    case
      when (t->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (t->>'id')::uuid
      else gen_random_uuid()
    end,
    p_event_id,
    t->>'name',
    coalesce((t->>'price')::numeric, 0),
    case when (t->>'ticket_count') ~ '^[0-9]+$' then (t->>'ticket_count')::int else null end,
    coalesce((t->>'position')::int, 0)
  from jsonb_array_elements(coalesce(p_tiers, '[]'::jsonb)) as t
  on conflict (id) do update
    set name = excluded.name,
        price = excluded.price,
        ticket_count = excluded.ticket_count,
        position = excluded.position
    where public.ticket_tiers.event_id = excluded.event_id;
end;
$$;

create or replace function public.replace_event_payment_methods(p_event_id uuid, p_methods jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_keep uuid[];
begin
  select coalesce(
    array_agg((m->>'id')::uuid) filter (where (m->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
    '{}'::uuid[]
  ) into v_keep
  from jsonb_array_elements(coalesce(p_methods, '[]'::jsonb)) as m;

  delete from public.payment_methods
  where event_id = p_event_id and not (id = any(v_keep));

  insert into public.payment_methods (id, event_id, bank, beneficiary, account, position)
  select
    case
      when (m->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (m->>'id')::uuid
      else gen_random_uuid()
    end,
    p_event_id,
    m->>'bank',
    m->>'beneficiary',
    m->>'account',
    coalesce((m->>'position')::int, 0)
  from jsonb_array_elements(coalesce(p_methods, '[]'::jsonb)) as m
  on conflict (id) do update
    set bank = excluded.bank,
        beneficiary = excluded.beneficiary,
        account = excluded.account,
        position = excluded.position
    where public.payment_methods.event_id = excluded.event_id;
end;
$$;

revoke all on function public.replace_event_tiers(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.replace_event_payment_methods(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.replace_event_tiers(uuid, jsonb) to service_role;
grant execute on function public.replace_event_payment_methods(uuid, jsonb) to service_role;

-- 6. Public availability: capacity minus what is taken, counted exactly the way
--    reserve_booking counts it (pending + approved). It returns aggregate counts
--    only, so the anon role can read it without any access to bookings.
create or replace function public.tier_availability(p_event_ids uuid[])
returns table (tier_id uuid, capacity int, taken int)
language sql
stable
security definer
set search_path = public
as $$
  select tt.id,
         tt.ticket_count,
         coalesce((
           select sum(b.quantity)
           from public.bookings b
           where b.tier_id = tt.id and b.status in ('pending', 'approved')
         ), 0)::int
  from public.ticket_tiers tt
  where tt.event_id = any(p_event_ids)
$$;

revoke all on function public.tier_availability(uuid[]) from public;
grant execute on function public.tier_availability(uuid[]) to anon, authenticated, service_role;
