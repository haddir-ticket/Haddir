-- ============================================================================
-- HADDIR MIGRATION 6: favourites live on the server
--
-- Until now a favourite was a list of event ids in the browser's localStorage,
-- so it was lost on another device and no reminder could ever reach the person
-- who favourited an event. This makes it a table keyed by the signed-in email.
--
-- Run after migration 5. Safe to run more than once.
--
-- Columns used by the app: user_email (lowercased, the same value profiles.user_id
-- and notifications.user_email hold), event_id (public.events.id), created_at
-- (the clock the favourite reminders count from).
-- ============================================================================

create table if not exists public.favourites (
  user_email text not null,
  event_id uuid not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_email, event_id)
);

-- "who favourited this event" is the question the reminder job asks, and
-- "what did this person favourite" is the question the favourites screen asks.
create index if not exists favourites_event_id_idx on public.favourites(event_id);
create index if not exists favourites_created_at_idx on public.favourites(created_at);

alter table public.favourites enable row level security;
revoke all on public.favourites from anon, authenticated;
grant all on public.favourites to service_role;

-- Verification:
--   select count(*) from public.favourites;
--   select conname from pg_constraint where conrelid = 'public.favourites'::regclass and contype = 'p';
