-- ============================================================================
-- HADDIR MIGRATION 11: the record of what was broadcast, by whom, to whom
--
-- The composer writes ordinary notifications rows, one per recipient, kind
-- 'system' (a kind the check constraint already allows, so this migration does
-- not touch that constraint). This table is the paper trail around a send: the
-- words, the audience, who pressed send, and how many rows actually landed
-- against how many were intended.
--
-- Run after migration 9. Safe to run more than once.
--
-- Columns used by the API: title, body, audience (role names, empty = everyone),
-- audience_label (what the screen showed), sent_by (the admin's email),
-- intended_count, landed_count, created_at.
-- ============================================================================

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text[] not null default '{}',
  audience_label text not null,
  sent_by text not null,
  intended_count integer not null default 0,
  landed_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists broadcasts_created_at_idx on public.broadcasts (created_at desc);

alter table public.broadcasts enable row level security;
revoke all on public.broadcasts from anon, authenticated;
grant all on public.broadcasts to service_role;

-- Verification:
--   select id, title, audience_label, sent_by, intended_count, landed_count, created_at
--     from public.broadcasts order by created_at desc limit 10;
