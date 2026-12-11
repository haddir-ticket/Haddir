-- ============================================================================
-- HADDIR MIGRATION 12: one row per browser that turned phone notifications on
--
-- The in-app bell is unchanged. This table only feeds web push: the sender reads
-- it, sends to each endpoint, and deletes a row when the browser answers 404 or
-- 410 (the subscription was thrown away). The endpoint is the key, so a browser
-- that subscribes again, or a second account on the same device, replaces the
-- row instead of adding another one.
--
-- Service role only: no anon and no authenticated access. The app writes to it
-- from a route handler that has already checked the session.
--
-- Run after migration 11. Safe to run more than once.
-- ============================================================================

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_email text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists push_subscriptions_user_email_idx
  on public.push_subscriptions (user_email);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant all on public.push_subscriptions to service_role;

-- Verification:
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'push_subscriptions' order by ordinal_position;
--   select indexname from pg_indexes where schemaname = 'public' and tablename = 'push_subscriptions';
