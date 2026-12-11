-- Haddir: policies for profiles and notifications, SECURITY DEFINER cleanup,
-- and the missing indexes. PREPARED ONLY, nothing run yet.
--
-- Assumes public.notifications(user_email, booking_id, kind, title, body,
-- ticket_no, created_at) as the app already uses it.

-- 1. profiles: a customer may read their own row and nothing else.
--    No write policy for anyone: the role column lives here, so a client-side
--    UPDATE policy would let any signed-in user make himself owner. Phone is
--    written by the server with the service role, and role changes go through
--    /api/admin/users with the service role after a role check in code.
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

drop policy if exists "users read their own profile" on public.profiles;
create policy "users read their own profile" on public.profiles
  for select to authenticated
  using (lower(user_id) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 2. notifications: a customer may read their own notices and nothing else.
--    No write policy: a client insert would let someone forge an "accepted"
--    notice for a booking that was never approved.
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;

drop policy if exists "users read their own notifications" on public.notifications;
create policy "users read their own notifications" on public.notifications
  for select to authenticated
  using (lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 3. SECURITY DEFINER functions: nothing in public may be executed by anon or
--    a signed-in user unless the app calls it on purpose. This catches whatever
--    the review found, including helpers created from the Supabase dashboard,
--    without needing its name. Event-trigger functions are unaffected: triggers
--    run as their owner, not through the ACL.
do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.proname not in (
        'reserve_booking', 'approve_booking', 'reject_booking',
        'replace_event_tiers', 'replace_event_payment_methods',
        'tier_availability', 'current_app_role',
        -- created by migration 3 (the gate scan); named here so re-running this
        -- file can never strip the permission it needs.
        'scan_ticket',
        -- the policy helpers from migrations 13, 14 and 17. The row-level
        -- policies call them, so a signed-in user must hold execute on them;
        -- without these names a re-run of this file strips the grant and every
        -- dashboard list of bookings and tickets comes back empty. Migration 17
        -- is what decides who may call them, including the versions that take
        -- an email, which are service_role only.
        'can_read_event_rows', 'can_read_booking_rows',
        'is_unscoped_scanner', 'can_act_on_event'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn.signature);
  end loop;
end $$;

-- The functions the app does need, with exactly the callers they need.
revoke all on function public.reserve_booking(uuid, uuid, uuid, int, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.approve_booking(uuid) from public, anon, authenticated;
revoke all on function public.reject_booking(uuid) from public, anon, authenticated;
revoke all on function public.replace_event_tiers(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.replace_event_payment_methods(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.reserve_booking(uuid, uuid, uuid, int, text, text, text, text, text) to service_role;
grant execute on function public.approve_booking(uuid) to service_role;
grant execute on function public.reject_booking(uuid) to service_role;
grant execute on function public.replace_event_tiers(uuid, jsonb) to service_role;
grant execute on function public.replace_event_payment_methods(uuid, jsonb) to service_role;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated, service_role;

-- Aggregate stock counts only: no booking rows, no customer data.
revoke all on function public.tier_availability(uuid[]) from public;
grant execute on function public.tier_availability(uuid[]) to anon, authenticated, service_role;

-- 4. Indexes. Foreign keys Postgres does not index by itself, plus the columns
--    the app filters on.
create index if not exists bookings_event_id_idx on public.bookings (event_id);
create index if not exists bookings_payment_method_id_idx on public.bookings (payment_method_id);
create index if not exists tickets_user_email_idx on public.tickets (user_email);
create index if not exists notifications_user_email_idx on public.notifications (user_email, created_at desc);
