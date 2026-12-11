-- ============================================================================
-- HADDIR MIGRATION 8: the reminder scheduler
--
-- Two families, both delivered as notifications rows the bell already shows:
--   A. an approved booking: 72h, 24h and 6h before the event starts.
--   B. a favourite: 24h, 48h and 72h after it was added, plus 24h before the
--      event starts, as a nudge to book.
--
-- Nothing is pre-queued. Every 15 minutes one job asks "what has come due right
-- now" and inserts only those rows. That single decision gives the behaviour:
--   * an event deleted -> nothing fires, the join finds no event;
--   * an event moved -> the offset is recomputed from the new start, so the
--     reminders move with it;
--   * someone who books inside 72h -> only the offsets that were still in the
--     future at the moment he booked fire (10h before -> the 6h one only);
--   * a job that was down for a while -> a reminder more than 6 hours late is
--     dropped instead of dumped on him, and nothing fires after the event starts;
--   * a booking approved late -> the offsets that passed while it sat pending
--     are dropped by the same 6-hour guard.
--
-- Dedupe: every reminder carries a dedupe_key and the unique index below makes a
-- second insert of the same reminder impossible, even if two sweeps overlap.
--
-- Time: events store start_date (date) + start_time (time) with no timezone, and
-- the app renders them in Africa/Khartoum. event_starts_at() builds the
-- timestamp in that zone so an offset is not shifted by the server's timezone.
--
-- Run after migration 7. Safe to run more than once.
-- ============================================================================

-- 1. One row per reminder, forever.
alter table public.notifications add column if not exists dedupe_key text;
create unique index if not exists notifications_dedupe_key_key
  on public.notifications (dedupe_key) where dedupe_key is not null;

-- 2. When the event starts, in the zone the app shows it in.
create or replace function public.event_starts_at(p_date date, p_time time)
returns timestamptz
language sql
immutable
as $$
  select ((p_date::timestamp + coalesce(p_time, time '00:00')) at time zone 'Africa/Khartoum')
$$;

-- 3. What is due right now. Read-only: the runbook uses it to show him exactly
--    what the next sweep would insert before anything is sent.
create or replace function public.due_reminders()
returns table (
  user_email text,
  booking_id uuid,
  kind text,
  title text,
  body text,
  dedupe_key text,
  due_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  with grace as (select interval '6 hours' as win),
  approved as (
    select b.id,
           lower(btrim(b.user_email)) as email,
           b.created_at,
           coalesce(b.booking_no, left(b.id::text, 8)) as booking_no,
           e.title as event_title,
           coalesce(nullif(btrim(e.venue), ''), e.city, '') as place,
           public.event_starts_at(e.start_date, e.start_time) as starts_at
    from public.bookings b
    join public.events e on e.id = b.event_id
    where b.status = 'approved'
      and b.user_email is not null
      and btrim(b.user_email) <> ''
  ),
  booking_offsets(hours, kind, title) as (
    values (72, 'reminder_72h', 'باقي 3 أيام على فعاليتك'),
           (24, 'reminder_24h', 'فعاليتك بكرة'),
           (6,  'reminder_6h',  'فعاليتك بعد 6 ساعات')
  ),
  booking_due as (
    select a.email as user_email,
           a.id as booking_id,
           o.kind,
           o.title,
           format('%s — %s. حجزك %s جاهز في التطبيق.', a.event_title, a.place, a.booking_no) as body,
           format('booking:%s:%sh', a.id, o.hours) as dedupe_key,
           a.starts_at - make_interval(hours => o.hours) as due_at
    from approved a
    cross join booking_offsets o
    cross join grace g
    where a.starts_at > now()
      and a.starts_at - make_interval(hours => o.hours) >= a.created_at
      and now() >= a.starts_at - make_interval(hours => o.hours)
      and now() <= a.starts_at - make_interval(hours => o.hours) + g.win
  ),
  fav as (
    select f.user_email as email,
           f.event_id,
           f.created_at,
           e.title as event_title,
           coalesce(nullif(btrim(e.venue), ''), e.city, '') as place,
           public.event_starts_at(e.start_date, e.start_time) as starts_at
    from public.favourites f
    join public.events e on e.id = f.event_id
    where btrim(f.user_email) <> ''
      -- he already booked this event: no nudge to book
      and not exists (
        select 1 from public.bookings b
        where b.event_id = f.event_id
          and lower(btrim(coalesce(b.user_email, ''))) = f.user_email
      )
  ),
  fav_offsets(hours, kind, title) as (
    values (24, 'reminder_fav_24h', 'الفعالية اللي حفظتها لسه متاحة'),
           (48, 'reminder_fav_48h', 'لسه ما حجزت في الفعالية اللي حفظتها'),
           (72, 'reminder_fav_72h', 'آخر تذكير: الفعالية اللي حفظتها')
  ),
  fav_after_add as (
    select f.email as user_email,
           null::uuid as booking_id,
           o.kind,
           o.title,
           format('%s — %s. احجز مكانك قبل ما تنتهي التذاكر.', f.event_title, f.place) as body,
           format('fav:%s:%s:%sh', f.email, f.event_id, o.hours) as dedupe_key,
           f.created_at + make_interval(hours => o.hours) as due_at
    from fav f
    cross join fav_offsets o
    cross join grace g
    where f.starts_at > now()
      and f.created_at + make_interval(hours => o.hours) <= f.starts_at
      and now() >= f.created_at + make_interval(hours => o.hours)
      and now() <= f.created_at + make_interval(hours => o.hours) + g.win
  ),
  fav_before_event as (
    select f.email as user_email,
           null::uuid as booking_id,
           'reminder_fav_event_24h'::text as kind,
           'باقي يوم على فعالية حفظتها'::text as title,
           format('%s — %s. باقي يوم وتقفل الفرصة، احجز الآن.', f.event_title, f.place) as body,
           format('fav:%s:%s:event24h', f.email, f.event_id) as dedupe_key,
           f.starts_at - interval '24 hours' as due_at
    from fav f
    cross join grace g
    where f.starts_at > now()
      and f.created_at <= f.starts_at - interval '24 hours'
      and now() >= f.starts_at - interval '24 hours'
      and now() <= f.starts_at - interval '24 hours' + g.win
  )
  select * from booking_due
  union all
  select * from fav_after_add
  union all
  select * from fav_before_event;
$$;

revoke all on function public.due_reminders() from public, anon, authenticated;
grant execute on function public.due_reminders() to service_role;

-- 4. The sweep itself. Inserts what due_reminders() returns and nothing else.
create or replace function public.dispatch_due_reminders()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted int := 0;
begin
  begin
    insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no, dedupe_key)
    select r.user_email, r.booking_id, r.kind, r.title, r.body, null, r.dedupe_key
    from public.due_reminders() r
    on conflict (dedupe_key) do nothing;
    get diagnostics v_inserted = row_count;
  exception
    when others then
      -- A reminder must never take the database down. The next sweep retries.
      v_inserted := 0;
  end;

  return v_inserted;
end $$;

revoke all on function public.dispatch_due_reminders() from public, anon, authenticated;
grant execute on function public.dispatch_due_reminders() to service_role;

-- 5. The schedule. pg_cron ships with Supabase; enable it in the dashboard
--    (Database -> Extensions -> pg_cron) or let the line below do it.
create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule('haddir-reminders');
exception
  when others then null;
end $$;

select cron.schedule('haddir-reminders', '*/15 * * * *', 'select public.dispatch_due_reminders();');

-- Verification:
--   select jobname, schedule, active from cron.job where jobname = 'haddir-reminders';
--   select * from public.due_reminders() order by due_at limit 50;   -- what the next sweep would insert
--   select kind, title, user_email, created_at from public.notifications
--    where kind like 'reminder%' order by created_at desc limit 20;
