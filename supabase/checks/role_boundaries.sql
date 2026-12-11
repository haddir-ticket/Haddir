-- STAGING ONLY. NEVER RUN THIS ON PRODUCTION.
-- ============================================================================
-- Do the role boundaries hold in the database itself?
--
-- Manual check, not part of the automatic suite: it needs a real database, and
-- it must be run against a staging project, never production.
--
-- The app enforces roles in the API routes. This asks the separate question of
-- what the database would hand out on its own, because the anon key ships in
-- the browser bundle: a table with row-level security off, or with a policy
-- that says "true", is readable by anyone who opens the page source.
--
-- Run each block in the Supabase SQL editor on staging. Every query returns the
-- rows that are a problem, so an empty result is a pass.
-- ============================================================================

-- 1. The tables the role screens read must not be open to anon at all.
--    A gate that scans tickets, an advertiser that reads its numbers, and a
--    reviewer that approves bookings all read these through the server, so the
--    browser has no reason to reach them directly.
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('bookings', 'tickets', 'event_assignments', 'profiles', 'events', 'ticket_tiers')
  and c.relrowsecurity is not true;

-- 2. No policy on those tables may be open to everyone.
--    `using (true)` on a table the browser can reach is the same as no policy
--    at all, except it looks deliberate.
select schemaname, tablename, policyname, roles, cmd, qual
from pg_policies
where schemaname = 'public'
  and tablename in ('bookings', 'tickets', 'event_assignments', 'profiles')
  and (qual = 'true' or qual is null and cmd in ('SELECT', 'ALL'))
  and ('anon' = any(roles) or 'public' = any(roles));

-- 3. A ticket row must not be readable by the anon role, which is what the
--    public ticket link uses only through the server.
select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('bookings', 'tickets', 'event_assignments')
  and grantee in ('anon')
  and privilege_type = 'SELECT';

-- 4. A booking may only be approved through a function that checks the caller.
--    If a role can execute an approval function directly, the route's role
--    check is bypassable.
select p.proname as function_name, r.rolname as granted_to
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
join information_schema.routine_privileges rp on rp.routine_name = p.proname
join pg_roles r on r.rolname = rp.grantee
where n.nspname = 'public'
  and p.proname in ('approve_booking', 'approve_free_booking', 'scan_ticket', 'reserve_booking')
  and r.rolname in ('anon', 'authenticated')
  and rp.privilege_type = 'EXECUTE';

-- 5. The advertiser boundary is a row, not a route: an advertiser must only see
--    events they are assigned to. This lists assignments that point at an
--    email with no profile, which is how a stale assignment leaks a screen to
--    nobody or to the wrong person after an email change.
select a.event_id, a.member_email
from event_assignments a
left join profiles p on lower(p.email) = lower(a.member_email)
where p.id is null;
