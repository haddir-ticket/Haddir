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
