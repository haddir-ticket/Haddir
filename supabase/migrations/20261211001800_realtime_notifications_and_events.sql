-- ============================================================================
-- HADDIR MIGRATION 18: the two tables the app listens to that never emitted
--
-- Realtime only sends changes for tables that are in the `supabase_realtime`
-- publication. Migration 1 added bookings and tickets; notifications and events
-- were never added, so the notifications screen and the event lists could never
-- update on their own. Subscribing to them returns "Unable to subscribe to
-- changes with given parameters", which is Supabase's way of saying the table
-- is not published.
--
-- Replica identity full is set on both, so an UPDATE carries the whole previous
-- row and a DELETE filtered on a column other than the primary key still
-- arrives. Supabase recommends it for exactly this case.
--
-- Safe to run more than once: each table is added only when it is not already
-- in the publication.
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events'
  ) then
    alter publication supabase_realtime add table public.events;
  end if;
end $$;

alter table public.notifications replica identity full;
alter table public.events replica identity full;

-- Verification: both rows should be there, and both tables should say f (full).
--   select tablename from pg_publication_tables
--   where pubname = 'supabase_realtime' and schemaname = 'public'
--   order by tablename;
--
--   select relname, relreplident from pg_class
--   where oid in ('public.notifications'::regclass, 'public.events'::regclass);
