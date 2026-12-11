-- ============================================================================
-- HADDIR MIGRATION 15: remember what the push service answered
--
-- Until now a push was invisible: lib/push.ts returned {sent, removed, skipped},
-- both callers discarded it, and every failure except 404/410 was swallowed. So
-- "did the notification arrive" could only be answered by looking at a phone.
--
-- Three columns fix that. After this, each row of push_subscriptions carries the
-- last thing the push service said about that device:
--   last_status   the HTTP status web-push returned: 201 accepted, 404/410 the
--                 subscription is gone, 401/403 a VAPID or auth problem,
--                 413 the payload was too large, 5xx the push service failed.
--                 Null when the call threw before any response.
--   last_error    the message that came with a failure, trimmed. Null on success.
--   last_sent_at  when that attempt finished, successful or not.
--
-- Rows deleted on 404/410 never get these values, because the row is gone; the
-- absence of a row is the record in that case.
--
-- Nothing else changes: same grants, still service-role only, still no anon or
-- authenticated access, and no data is touched. Safe to run more than once.
-- ============================================================================

alter table public.push_subscriptions
  add column if not exists last_status int,
  add column if not exists last_error text,
  add column if not exists last_sent_at timestamptz;

comment on column public.push_subscriptions.last_status is 'HTTP status web-push returned for the last send to this endpoint; null when the call threw without a response.';
comment on column public.push_subscriptions.last_error is 'Message from the last failed send, trimmed to 300 characters. Null on success.';
comment on column public.push_subscriptions.last_sent_at is 'When the last send attempt to this endpoint finished.';

-- Verification:
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'push_subscriptions'
--    order by ordinal_position;
--   select user_email, created_at, last_status, last_error, last_sent_at
--     from public.push_subscriptions order by created_at desc;
