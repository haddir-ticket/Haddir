-- ============================================================================
-- HADDIR MIGRATION 13: an event-scoped reviewer acts only on assigned events
--
-- Two holes closed, in the database itself so a bypassed route cannot reopen
-- them:
--
--   1. approve_booking / reject_booking only looked at the booking id. An
--      organizer or an event supervisor could approve or reject a booking of an
--      event that was never assigned to them. They now take the reviewer's email
--      and refuse (errcode HDR06) when the event is not theirs.
--
--   2. scan_ticket only checked the assignment when p_event_id was given. A scan
--      without an event id skipped the check and burned the ticket anyway. Now a
--      null event id is a refusal for everyone except the owner and the
--      administrative supervisor, and the assignment is always consulted.
--
-- The rule lives in one place, public.can_act_on_event(): the owner and the
-- administrative supervisor may act on any event; an organizer or an event
-- supervisor only on the events in event_assignments for their email. Nobody
-- gains access they did not already have; only the extra reach is removed.
--
-- Safe to run more than once: every object is dropped-if-exists and created
-- again, and no data is touched.
--
-- Note: migration 2 revokes on approve_booking(uuid) / reject_booking(uuid) by
-- name. After this file those one-argument versions are gone, so re-running
-- migration 2 afterwards would fail on those two lines. Nothing else in it
-- depends on them.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. The rule, in one place
-- ---------------------------------------------------------------------------
create or replace function public.can_act_on_event(p_email text, p_event_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_role text;
begin
  if v_email = '' or p_event_id is null then
    return false;
  end if;

  select pr.role::text into v_role
  from public.profiles pr
  where lower(pr.user_id) = v_email
  limit 1;

  if v_role in ('owner', 'admin_supervisor') then
    return true;
  end if;

  return exists (
    select 1 from public.event_assignments ea
    where ea.event_id = p_event_id
      and lower(ea.member_email) = v_email
  );
end;
$$;

-- The owner and the administrative supervisor are the only roles that may scan
-- without naming an event. Everyone else must say which event they are on.
create or replace function public.is_unscoped_scanner(p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select pr.role::text in ('owner', 'admin_supervisor')
    from public.profiles pr
    where lower(pr.user_id) = lower(btrim(coalesce(p_email, '')))
    limit 1
  ), false);
$$;

revoke all on function public.can_act_on_event(text, uuid) from public, anon, authenticated;
revoke all on function public.is_unscoped_scanner(text) from public, anon, authenticated;
grant execute on function public.can_act_on_event(text, uuid) to service_role;
grant execute on function public.is_unscoped_scanner(text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. approve_booking / reject_booking: the reviewer is now part of the call
-- ---------------------------------------------------------------------------
drop function if exists public.approve_booking(uuid);
drop function if exists public.reject_booking(uuid);

create or replace function public.approve_booking(p_booking_id uuid, p_reviewer text default null)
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

  -- An organizer or an event supervisor may only review the events the dashboard
  -- assigned to them. The owner and the administrative supervisor are never
  -- scoped. The route checks the same thing first; this is the database's own
  -- refusal, so a bypass of the route still cannot approve a foreign booking.
  if not public.can_act_on_event(p_reviewer, v_booking.event_id) then
    raise exception 'هذا الحجز تابع لفعالية غير مسندة لك' using errcode = 'HDR06';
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

create or replace function public.reject_booking(p_booking_id uuid, p_reviewer text default null)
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

  if not public.can_act_on_event(p_reviewer, v_booking.event_id) then
    raise exception 'هذا الحجز تابع لفعالية غير مسندة لك' using errcode = 'HDR06';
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

revoke all on function public.approve_booking(uuid, text) from public, anon, authenticated;
revoke all on function public.reject_booking(uuid, text) from public, anon, authenticated;
grant execute on function public.approve_booking(uuid, text) to service_role;
grant execute on function public.reject_booking(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. scan_ticket: a null event id no longer skips the assignment check
-- ---------------------------------------------------------------------------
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

  -- A missing event id used to skip both checks below. It no longer does: the
  -- owner and the administrative supervisor may scan without an event, and for
  -- anyone else a null event id is a refusal, not a way around the assignment.
  if p_event_id is null then
    if not public.is_unscoped_scanner(v_scanner) then
      return query select 'event_required'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, null::timestamptz, null::text;
      return;
    end if;
  elsif v_booking.event_id is distinct from p_event_id then
    return query select 'other_event'::text, v_ticket.ticket_no, v_holder, v_booking.quantity, v_tier, v_event, null::timestamptz, null::text;
    return;
  end if;

  -- The event is now always known, so the assignment is always consulted.
  if not public.can_act_on_event(v_scanner, v_booking.event_id) then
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

revoke all on function public.scan_ticket(text, uuid, text) from public, anon, authenticated;
grant execute on function public.scan_ticket(text, uuid, text) to service_role;

-- Verification:
--   select public.can_act_on_event('<supervisor email>', '<event id>');   -- true only if assigned
--   select public.is_unscoped_scanner('<supervisor email>');              -- false for organizer/supervisor
--   select public.approve_booking('<booking id of a foreign event>', '<supervisor email>');  -- error HDR06
--   select * from public.scan_ticket('<code>', null, '<supervisor email>');  -- out_status = event_required
