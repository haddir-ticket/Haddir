-- ============================================================================
-- HADDIR MIGRATION 14: row-level security follows the event assignment
--
-- Migration 13 stopped the routes and the SQL functions from reaching past an
-- assignment. This closes the same gap one layer lower, where it could still be
-- walked around: the select policies on public.bookings and public.tickets only
-- looked at the role. Any event_supervisor could take the token that
-- /api/realtime-token hands to any signed-in user, call Supabase's REST API
-- directly with the public anon key, and read every booking and every ticket.
--
-- After this file a row is visible when:
--   * the caller's email is assigned to that row's event in event_assignments
--     and the caller's role is event_supervisor,
--   * or the caller is the owner or the administrative supervisor,
--   * or, on tickets only, the ticket is the caller's own (that policy is
--     untouched, exactly as it was).
--
-- Nothing is widened. The role set is the same one the old policies named,
-- minus the dead 'admin'. A customer's reach is unchanged: tickets by their own
-- email, and bookings never had a customer branch, so it still has none. An
-- organizer had no select reach through this key before and still has none; the
-- organizer and gate screens read through the service-role routes, which is
-- where their event scoping already lives (app/api/organizer/events). An event
-- supervisor who was assigned nothing now sees nothing.
--
-- The 'admin' role is gone from both policies. It cannot be held by anyone: the
-- role check constraint installed by 20261210000300 only allows customer, owner,
-- admin_supervisor, event_supervisor, organizer and advertiser, and that same
-- migration moved every old 'admin' row to 'owner'. The app has no such role
-- either (lib/roles.ts). It was dead text.
--
-- Safe to run more than once: policies are dropped-if-exists and created again,
-- functions are create-or-replace, and no data is touched.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Who may read a row of an event: the same roles as before, now narrowed to
--    the assignment. The owner and the administrative supervisor keep the whole
--    platform; an event supervisor keeps the events assigned to them.
-- ---------------------------------------------------------------------------
create or replace function public.can_read_event_rows(p_email text, p_event_id uuid)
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
  if v_email = '' then
    return false;
  end if;

  select pr.role::text into v_role
  from public.profiles pr
  where lower(pr.user_id) = v_email
  limit 1;

  if v_role in ('owner', 'admin_supervisor') then
    return true;
  end if;

  if v_role = 'event_supervisor' and p_event_id is not null then
    return exists (
      select 1 from public.event_assignments ea
      where ea.event_id = p_event_id
        and lower(ea.member_email) = v_email
    );
  end if;

  return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. A ticket's event is its booking's event. The lookup has to run as the
--    definer, because the caller has no select on bookings from inside a policy
--    that is itself deciding what they may read.
-- ---------------------------------------------------------------------------
create or replace function public.can_read_booking_rows(p_email text, p_booking_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_found boolean := false;
  v_event uuid;
begin
  if p_booking_id is null then
    return public.is_unscoped_scanner(p_email);
  end if;

  select true, b.event_id into v_found, v_event
  from public.bookings b
  where b.id = p_booking_id;

  -- A booking that is gone, or one with no event, is visible to the two roles
  -- that could already see every row, and to nobody else.
  if not coalesce(v_found, false) or v_event is null then
    return public.is_unscoped_scanner(p_email);
  end if;

  return public.can_read_event_rows(p_email, v_event);
end;
$$;

-- A policy is evaluated as the caller, so the caller needs execute on the
-- functions it calls. They only ever answer true or false; they hand back no
-- rows. is_unscoped_scanner() is the owner/admin_supervisor check from
-- migration 13.
revoke all on function public.can_read_event_rows(text, uuid) from public, anon;
revoke all on function public.can_read_booking_rows(text, uuid) from public, anon;
grant execute on function public.can_read_event_rows(text, uuid) to authenticated, service_role;
grant execute on function public.can_read_booking_rows(text, uuid) to authenticated, service_role;
grant execute on function public.is_unscoped_scanner(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. bookings: role-only becomes assignment-aware
-- ---------------------------------------------------------------------------
drop policy if exists "dashboard roles read bookings" on public.bookings;
drop policy if exists "assigned roles read bookings" on public.bookings;

create policy "assigned roles read bookings" on public.bookings
  for select to authenticated
  using (
    public.can_read_event_rows(auth.jwt() ->> 'email', event_id)
    or (event_id is null and public.is_unscoped_scanner(auth.jwt() ->> 'email'))
  );

-- ---------------------------------------------------------------------------
-- 4. tickets: same rule, reached through the booking. The customer policy
--    ("customers read their own tickets") is deliberately left alone; permissive
--    policies are ORed, so a customer keeps their own rows and gains nothing.
-- ---------------------------------------------------------------------------
drop policy if exists "dashboard roles read tickets" on public.tickets;
drop policy if exists "assigned roles read tickets" on public.tickets;

create policy "assigned roles read tickets" on public.tickets
  for select to authenticated
  using (public.can_read_booking_rows(auth.jwt() ->> 'email', booking_id));

-- Verification, as a given signed-in person:
--   select set_config('request.jwt.claims', '{"email":"<their email>"}', true);
--   set local role authenticated;
--   select count(*) from public.bookings;   -- only the events assigned to them
--   select count(*) from public.tickets;    -- only their events, plus their own
