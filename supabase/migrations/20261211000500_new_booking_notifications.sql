-- ============================================================================
-- HADDIR MIGRATION 5: a notification for the people who review bookings
--
-- Run after migration 4 (20261211000400). Safe to run more than once.
-- When a booking arrives, every account that may review it gets one row:
-- the owner, and the event supervisor and admin supervisor assigned to that
-- booking's event. The advertiser is deliberately not included.
--
-- Columns used here are the ones the app itself writes and reads:
--   bookings: event_id, tier_id, quantity, total, user_name, user_email, booking_no
--             (create table + 20261209000300 + the reserve_booking insert)
--   profiles: user_id holds the lowercased email, role in (owner/admin/...)
--             (lib/user-role.ts, current_app_role(), scan_ticket())
--   notifications: user_email, booking_id, kind, title, body, ticket_no, read_at
--             (written by approve_booking/reject_booking, read by /api/notifications)
-- The notifications create statement itself is not in this repo, so if his table
-- lacks any of those columns this migration will fail loudly at creation time,
-- which is the safe direction: it does not touch bookings until it succeeds.
-- ============================================================================

-- 1. One row per recipient. The old constraint allowed a single row per
--    (booking, kind), so only the first recipient would ever have been stored.
do $$
declare
  c record;
  cols text[];
begin
  for c in
    select conname, conkey from pg_constraint
    where conrelid = 'public.notifications'::regclass and contype = 'u'
  loop
    select array_agg(a.attname order by a.attname) into cols
    from unnest(c.conkey) as k(attnum)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum;
    if cols = array['booking_id','kind'] then
      execute format('alter table public.notifications drop constraint %I', c.conname);
    end if;
  end loop;

  if not exists (select 1 from pg_constraint where conname = 'notifications_booking_kind_user_key') then
    alter table public.notifications
      add constraint notifications_booking_kind_user_key unique (booking_id, kind, user_email);
  end if;
end $$;

-- 2. The fan-out. AFTER INSERT so it runs for every path that creates a
--    booking, and so it never sits inside the capacity-checking transaction.
create or replace function public.notify_new_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_title text;
  v_tier text;
  v_customer text;
  v_booking_no text;
  v_body text;
  v_email text;
begin
  -- A notification must never be the reason a booking fails. Everything below is
  -- best effort: any error (missing profile, odd row, constraint) is swallowed and
  -- the booking still lands.
  begin
    select e.title into v_event_title from public.events e where e.id = new.event_id;
    select tt.name into v_tier from public.ticket_tiers tt where tt.id = new.tier_id;

    v_customer := coalesce(nullif(btrim(new.user_name), ''), nullif(btrim(new.user_email), ''), 'عميل');
    v_booking_no := coalesce(new.booking_no, left(new.id::text, 8));
    v_body := format(
      'الفعالية: %s • الحجز: %s • الفئة: %s • العدد: %s • المبلغ: %s ج.س • العميل: %s',
      coalesce(v_event_title, 'فعالية'), v_booking_no, coalesce(v_tier, 'تذكرة'),
      new.quantity, coalesce(new.total, 0), v_customer
    );

    for v_email in
      select distinct email from (
        -- the owner (rows written before the six-role migration still say 'admin')
        select lower(p.user_id) as email
        from public.profiles p
        where p.role in ('owner', 'admin')
        union
        -- supervisors assigned to this event, and only this event
        select lower(a.member_email) as email
        from public.event_assignments a
        join public.profiles p2 on lower(p2.user_id) = lower(a.member_email)
        where a.event_id = new.event_id
          and p2.role in ('event_supervisor', 'admin_supervisor')
      ) recipients
      where email is not null and email <> ''
    loop
      insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no)
      values (v_email, new.id, 'new_booking', 'حجز جديد بانتظار المراجعة', v_body, null)
      on conflict (booking_id, kind, user_email) do nothing;
    end loop;
  exception
    when others then
      null;
  end;

  return new;
end $$;

revoke all on function public.notify_new_booking() from public, anon, authenticated;

drop trigger if exists bookings_notify_new on public.bookings;
create trigger bookings_notify_new
  after insert on public.bookings
  for each row execute function public.notify_new_booking();


-- 3. Someone added to an event later is added to help, so they must see the
--    bookings that are already there, not only the next one. When a row lands in
--    event_assignments for a supervisor role, that member gets a new_booking row
--    for the event's existing bookings. Capped at the 200 most recent bookings of
--    that event, so one assignment on a huge event cannot insert thousands of rows.
create or replace function public.notify_new_assignment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_role text;
  r record;
begin
  begin
    v_email := lower(coalesce(new.member_email, ''));
    if v_email = '' then
      return new;
    end if;

    select p.role into v_role from public.profiles p where lower(p.user_id) = v_email limit 1;
    if v_role is null or v_role not in ('event_supervisor', 'admin_supervisor') then
      return new;
    end if;

    for r in
      select b.id, b.booking_no, b.quantity, b.total, b.user_name, b.user_email,
             e.title as event_title, tt.name as tier_name
      from public.bookings b
      left join public.events e on e.id = b.event_id
      left join public.ticket_tiers tt on tt.id = b.tier_id
      where b.event_id = new.event_id
      order by b.created_at desc nulls last
      limit 200
    loop
      insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no)
      values (
        v_email, r.id, 'new_booking', 'حجز جديد بانتظار المراجعة',
        format(
          'الفعالية: %s • الحجز: %s • الفئة: %s • العدد: %s • المبلغ: %s ج.س • العميل: %s',
          coalesce(r.event_title, 'فعالية'),
          coalesce(r.booking_no, left(r.id::text, 8)),
          coalesce(r.tier_name, 'تذكرة'),
          r.quantity, coalesce(r.total, 0),
          coalesce(nullif(btrim(r.user_name), ''), nullif(btrim(r.user_email), ''), 'عميل')
        ),
        null
      )
      on conflict (booking_id, kind, user_email) do nothing;
    end loop;
  exception
    when others then
      null;
  end;

  return new;
end $$;

revoke all on function public.notify_new_assignment() from public, anon, authenticated;

drop trigger if exists event_assignments_notify on public.event_assignments;
create trigger event_assignments_notify
  after insert on public.event_assignments
  for each row execute function public.notify_new_assignment();

-- Verification (should return one row per recipient of that booking):
--   select user_email, kind, title from public.notifications
--   where kind = 'new_booking' order by created_at desc limit 20;
--   select conname from pg_constraint where conname = 'notifications_booking_kind_user_key';
