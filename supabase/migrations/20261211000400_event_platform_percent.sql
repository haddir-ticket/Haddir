-- ============================================================================
-- HADDIR MIGRATION 4: the platform's percentage on each event
--
-- Run after migration 3 (20261211000300). Safe to run more than once.
-- Entered by the admin in the event form. It is never shown on the public event
-- page, but the advertiser does see the figures computed from it (نسبة المنصة
-- وصافي الفعالية) on his dashboard and in his report.
-- ============================================================================

alter table public.events
  add column if not exists platform_percent numeric(5,2);

-- 0 to 100, and null means "not set yet" rather than 0.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'events_platform_percent_check'
  ) then
    alter table public.events
      add constraint events_platform_percent_check
      check (platform_percent is null or (platform_percent >= 0 and platform_percent <= 100));
  end if;
end $$;

comment on column public.events.platform_percent is
  'نسبة المنصة من مبيعات الفعالية (0-100). تُدخلها الإدارة في نموذج الفعالية، ولا تظهر في صفحة الفعالية العامة؛ المعلن يرى نسبة المنصة وصافي الفعالية المحسوبين منها في لوحته وتقريره.';

-- Verification:
--   select column_name, data_type, numeric_precision, numeric_scale
--   from information_schema.columns
--   where table_schema = 'public' and table_name = 'events' and column_name = 'platform_percent';
--   select conname from pg_constraint where conname = 'events_platform_percent_check';
