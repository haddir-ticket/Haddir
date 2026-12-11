-- ============================================================================
-- Is every table in public protected?
--
-- Ready to run in the Supabase SQL editor. It changes nothing: it reports, for
-- every table, whether row-level security is switched on and how many policies
-- it has, and it says which of the three states the table is in.
--
--   ok                 RLS on, at least one policy: the table is reachable by
--                      whoever the policies name, and by nobody else.
--   server-only        RLS on, no policies: only the service-role key can read
--                      or write it. That is a valid choice for a table the app
--                      only touches from the server, but it should be a choice.
--   FAIL               RLS off: anyone holding the anon key can read the whole
--                      table. The anon key ships in the browser bundle.
--
-- Expected today: no FAIL rows. favourites, broadcasts and push_subscriptions
-- are server-only by design (their routes use the service-role key).
-- ============================================================================

select
  c.relname                                              as table_name,
  c.relrowsecurity                                       as rls_enabled,
  count(p.polname)                                       as policies,
  case
    when not c.relrowsecurity then 'FAIL: readable by anyone with the anon key'
    when count(p.polname) = 0 then 'server-only (no client policies)'
    else 'ok'
  end                                                    as verdict
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
left join pg_policy p on p.polrelid = c.oid
where n.nspname = 'public'
  and c.relkind = 'r'          -- tables; views are not covered by RLS
group by c.relname, c.relrowsecurity
order by (not c.relrowsecurity) desc, c.relname;

-- One line to keep an eye on over time: anything above zero is a table the
-- browser can read without a policy standing in the way.
select count(*) as tables_without_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- ============================================================================
-- Functions: who may call what.
--
-- A SECURITY DEFINER function in public runs with the rights of its owner, so
-- it must be callable only by the roles that need it. The row to watch is a
-- function a signed-in user (or anon) can call that takes a text argument: the
-- policies need such a helper to be executable, but if it takes the address as
-- a parameter the caller can pass somebody else's and learn that person's
-- permissions. The version that reads auth.jwt() ->> 'email' and takes no
-- address is the safe shape.
--
-- Expected today: no FAIL rows. The only definer functions a client may call
-- are the policy helpers with no address, current_app_role() and
-- tier_availability(uuid[]), which returns stock counts only.
-- ============================================================================

select
  p.oid::regprocedure::text                                  as function,
  p.prosecdef                                                as security_definer,
  has_function_privilege('anon', p.oid, 'execute')           as anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'execute')  as signed_in_can_execute,
  case
    when not p.prosecdef then 'ok: not a definer function'
    when not (has_function_privilege('anon', p.oid, 'execute')
              or has_function_privilege('authenticated', p.oid, 'execute'))
      then 'ok: service-role only'
    when pg_get_function_identity_arguments(p.oid) ~ '\mtext\M'
      then 'FAIL: a client can call it and it takes a text argument'
    when has_function_privilege('anon', p.oid, 'execute')
      then 'FAIL: anon can call a definer function'
    else 'ok: client-callable, takes no address'
  end                                                        as verdict
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
order by (case
            when p.prosecdef
             and (has_function_privilege('anon', p.oid, 'execute')
                  or has_function_privilege('authenticated', p.oid, 'execute'))
             and pg_get_function_identity_arguments(p.oid) ~ '\mtext\M' then 0
            when p.prosecdef and has_function_privilege('anon', p.oid, 'execute') then 1
            else 2
          end), p.proname;
