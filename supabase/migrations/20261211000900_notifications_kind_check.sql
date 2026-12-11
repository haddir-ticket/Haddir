-- ============================================================================
-- HADDIR MIGRATION 9: let notifications.kind hold every kind the app writes
--
-- The table carried a check constraint that allowed only accepted, rejected,
-- pending and system. Everything else was refused by the database, and because
-- every insert of a new kind sits inside an exception guard (the booking trigger,
-- the welcome trigger, the reminder dispatcher), the refusal was swallowed and
-- looked like "nothing happened".
--
-- That is why migration 5's new_booking rows never arrived: the insert was
-- rejected by this constraint, not by anything in the trigger.
--
-- This replaces the constraint with the full set. It does not backfill the
-- notifications that were lost while the old constraint was in place.
--
-- Run after migration 5. Safe to run more than once.
-- ============================================================================

do $$
declare
  c record;
begin
  -- Drop whatever check constraint guards kind, whatever it is called: the one
  -- we were told about is notifications_kind_check, but the search below finds it
  -- by what it does, not by its name, so a differently named copy is caught too.
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.notifications'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%kind%'
      and (pg_get_constraintdef(oid) ilike '%accepted%' or pg_get_constraintdef(oid) ilike '%system%')
  loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.notifications
  add constraint notifications_kind_check check (
    kind in (
      -- what was already allowed
      'accepted',
      'rejected',
      'pending',
      'system',
      -- migration 5: a booking arrived for someone who reviews bookings
      'new_booking',
      -- migration 7: the guest's ticket was scanned in
      'welcome',
      -- migration 8, family A: an approved booking is coming up
      'reminder_72h',
      'reminder_24h',
      'reminder_6h',
      -- migration 8, family B: a favourite, nudging him to book
      'reminder_fav_24h',
      'reminder_fav_48h',
      'reminder_fav_72h',
      'reminder_fav_event_24h'
    )
  );

-- Verification: lists the allowed values exactly as the database holds them.
select conname, pg_get_constraintdef(oid) as allowed_values
from pg_constraint
where conrelid = 'public.notifications'::regclass and contype = 'c';
