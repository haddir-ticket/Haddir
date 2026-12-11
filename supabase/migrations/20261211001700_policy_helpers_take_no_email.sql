-- ============================================================================
-- HADDIR MIGRATION 17: the policy helpers stop taking an email argument
--
-- Migration 14 put the assignment rule into two helpers, and a policy is
-- evaluated as the caller, so the caller has to hold execute on them. That is
-- what made them dangerous: they took the person's email as a parameter, so a
-- signed-in user could call them over the REST API and ask about somebody else.
--
-- Confirmed against the live project before this file was written: a session
-- holding nothing but an ordinary customer account could post
-- {"p_email":"<the owner's address>"} to /rest/v1/rpc/is_unscoped_scanner and
-- get `true` back, and `false` for an address that is not an owner. Nothing
-- leaked beyond that one boolean: the helpers answer true or false and hand
-- back no rows, and no data was readable that the caller could not already
-- read. What it gave away is who is worth attacking: which addresses are owner
-- or administrative supervisor, and which are assigned to which event.
--
-- The fix is to take the address away from the caller. Each helper now has a
-- version that takes no email at all and reads auth.jwt() ->> 'email' itself,
-- so calling it can only ever ask about yourself. The policies call those. The
-- versions that still take an email stay for the service-role functions that
-- genuinely need one (approve_booking, reject_booking and scan_ticket receive
-- the reviewer's address from the route), and are executable by service_role
-- only, never by anon or a signed-in user.
--
-- Behaviour is unchanged for every legitimate path: same functions, same rule,
-- same answers. The only difference is where the address comes from.
--
-- Safe to run more than once: functions are create-or-replace, policies are
-- dropped-if-exists and created again, and the revokes are idempotent.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. The three questions, now asked about whoever is calling. Each one just
--    hands the caller's own address to the function that already held the rule,
--    so there is one copy of the rule and no second implementation to drift.
-- ---------------------------------------------------------------------------
create or replace function public.can_read_event_rows(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_read_event_rows(
    lower(coalesce(auth.jwt() ->> 'email', '')),
    p_event_id
  );
$$;

create or replace function public.can_read_booking_rows(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_read_booking_rows(
    lower(coalesce(auth.jwt() ->> 'email', '')),
    p_booking_id
  );
$$;

create or replace function public.is_unscoped_scanner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_unscoped_scanner(
    lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Who may call what.
--
--    The versions that take an email: service_role only. They are found by
--    looking them up in the catalog instead of writing their signature out,
--    because a written signature is wrong the moment an argument moves, and
--    because a regprocedure prints relative to search_path: unqualified it does
--    not resolve in a session whose search_path leaves out public. On the live
--    project the revoke written that way did not take and had to be run by
--    hand. Schema and name are quoted here and the argument list comes from the
--    catalog, so the statement no longer depends on either.
--
--    The versions that take no email: a policy is evaluated as the caller, so
--    a signed-in user must hold execute. They answer about that same user and
--    nothing else, which is what makes the grant harmless.
-- ---------------------------------------------------------------------------
do $$
declare
  fn record;
begin
  for fn in
    select n.nspname                                 as schema_name,
           p.proname                                 as function_name,
           pg_get_function_identity_arguments(p.oid) as argument_list
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'can_read_event_rows', 'can_read_booking_rows',
        'is_unscoped_scanner', 'can_act_on_event'
      )
      and pg_get_function_identity_arguments(p.oid) ~ '\mtext\M'
  loop
    execute format(
      'revoke all on function %I.%I(%s) from public, anon, authenticated',
      fn.schema_name, fn.function_name, fn.argument_list
    );
    execute format(
      'grant execute on function %I.%I(%s) to service_role',
      fn.schema_name, fn.function_name, fn.argument_list
    );
  end loop;
end $$;

revoke all on function public.can_read_event_rows(uuid) from public, anon;
revoke all on function public.can_read_booking_rows(uuid) from public, anon;
revoke all on function public.is_unscoped_scanner() from public, anon;

grant execute on function public.can_read_event_rows(uuid) to authenticated, service_role;
grant execute on function public.can_read_booking_rows(uuid) to authenticated, service_role;
grant execute on function public.is_unscoped_scanner() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. The policies call the versions that read the caller's own session. The
--    rule they express is the same one migration 14 wrote: an owner and an
--    administrative supervisor see every row, an event supervisor sees the
--    events assigned to them, a customer keeps their own tickets through the
--    untouched policy beside this one, and nobody else sees anything.
-- ---------------------------------------------------------------------------
drop policy if exists "assigned roles read bookings" on public.bookings;

create policy "assigned roles read bookings" on public.bookings
  for select to authenticated
  using (
    public.can_read_event_rows(event_id)
    or (event_id is null and public.is_unscoped_scanner())
  );

drop policy if exists "assigned roles read tickets" on public.tickets;

create policy "assigned roles read tickets" on public.tickets
  for select to authenticated
  using (public.can_read_booking_rows(booking_id));

-- Verification, as a given signed-in person (no service role):
--   select public.is_unscoped_scanner();                 -- their own answer
--   select public.is_unscoped_scanner('someone@else');   -- permission denied
--   select public.can_read_event_rows('<event id>');     -- their own answer
--   select public.can_read_event_rows('someone@else', '<event id>');
--                                                        -- permission denied
--   select count(*) from public.bookings;                -- unchanged: only
--                                                        -- their assigned events
--
-- Note: running 20261211001400 again after this file recreates the versions
-- that take an email and grants them to authenticated, which reopens the
-- oracle. The policies keep working either way. npm run check:rls now fails on
-- that grant, and supabase/checks/rls_coverage.sql reports it as a FAIL row.

-- ---------------------------------------------------------------------------
-- 4. The file checks its own effect.
--
--    On the live project the revoke did not take and nothing said so. This
--    block asks the catalog whether the end state is the one this file is for,
--    and raises if it is not, so a run that lands half of it rolls back and
--    says why instead of looking finished.
-- ---------------------------------------------------------------------------
do $$
declare
  offenders text;
  missing    text;
begin
  select string_agg(p.oid::regprocedure::text, ', ')
    into offenders
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in (
      'can_read_event_rows', 'can_read_booking_rows',
      'is_unscoped_scanner', 'can_act_on_event'
    )
    and pg_get_function_identity_arguments(p.oid) ~ '\mtext\M'
    and (
      has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute')
    );

  if offenders is not null then
    raise exception 'a client can still call a helper that takes an email: %', offenders;
  end if;

  select string_agg(w.name, ', ')
    into missing
  from (values
          ('can_read_event_rows', 1),
          ('can_read_booking_rows', 1),
          ('is_unscoped_scanner', 0)
       ) as w(name, nargs)
  where not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = w.name
      and p.pronargs = w.nargs
      and has_function_privilege('authenticated', p.oid, 'execute')
  );

  if missing is not null then
    raise exception 'the policies cannot call these any more: %', missing;
  end if;
end $$;
