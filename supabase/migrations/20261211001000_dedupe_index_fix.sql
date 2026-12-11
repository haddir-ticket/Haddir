-- ============================================================================
-- HADDIR MIGRATION 10: the dedupe index has to be a plain unique index
--
-- Migration 8 created
--   create unique index notifications_dedupe_key_key
--     on public.notifications (dedupe_key) where dedupe_key is not null;
-- and then inserted with
--   on conflict (dedupe_key) do nothing;
-- A partial unique index cannot be used as the arbiter for ON CONFLICT unless the
-- statement repeats the index predicate, so that insert raises
-- "there is no unique or exclusion constraint matching the ON CONFLICT
-- specification" — and the dispatcher swallows it, which means every reminder
-- would have failed silently forever, exactly like new_booking did.
--
-- The predicate was never needed: a plain unique index already allows any number
-- of NULLs (NULL is never equal to NULL), so rows without a dedupe_key — the
-- new_booking, welcome and accepted/rejected rows — are unaffected.
--
-- Run after migration 8. Safe to run more than once.
-- ============================================================================

drop index if exists public.notifications_dedupe_key_key;

create unique index if not exists notifications_dedupe_key_key
  on public.notifications (dedupe_key);

-- Verification: shows the index without a WHERE clause.
select indexdef from pg_indexes
 where schemaname = 'public' and indexname = 'notifications_dedupe_key_key';
