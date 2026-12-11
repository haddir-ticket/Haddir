-- ============================================================================
-- HADDIR MIGRATION 7: a welcome notification when a ticket is scanned in
--
-- The guest gets one row in his bell the first time his ticket is scanned at the
-- gate, wishing him a good time and naming the event. A second scan of the same
-- ticket must never greet him twice.
--
-- Why a trigger and not a change inside scan_ticket(): the ticket's used_at is
-- set exactly once, guarded by "where used_at is null", so "used_at went from
-- null to a timestamp" is the one event that means "he just came in". The
-- trigger fires on that transition only, and the unique constraint from
-- migration 5 (booking_id, kind, user_email) makes a duplicate impossible even
-- if the same row were touched twice.
--
-- Run after migration 5. Safe to run more than once.
--
-- Columns used: tickets.booking_id, tickets.ticket_no, tickets.used_at,
--   bookings.user_email, events.title (all proven by scan_ticket() and
--   approve_booking(), which write and read them), notifications.user_email,
--   booking_id, kind, title, body, ticket_no.
-- ============================================================================

create or replace function public.notify_welcome_on_entry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_event text;
begin
  -- A greeting must never be the reason a scan fails. Anything unexpected here
  -- is swallowed and the gate carries on.
  begin
    if new.booking_id is null then
      return new;
    end if;

    select lower(coalesce(b.user_email, '')), e.title
      into v_email, v_event
      from public.bookings b
      left join public.events e on e.id = b.event_id
     where b.id = new.booking_id;

    if v_email is null or v_email = '' then
      return new;
    end if;

    insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no)
    values (
      v_email,
      new.booking_id,
      'welcome',
      'أهلًا بك في ' || coalesce(v_event, 'الفعالية'),
      format('تذكرتك %s اتأكدت عند البوابة. نتمنى لك وقتًا ممتعًا في %s.', coalesce(new.ticket_no, ''), coalesce(v_event, 'الفعالية')),
      new.ticket_no
    )
    on conflict (booking_id, kind, user_email) do nothing;
  exception
    when others then
      null;
  end;

  return new;
end $$;

revoke all on function public.notify_welcome_on_entry() from public, anon, authenticated;

drop trigger if exists tickets_welcome_on_entry on public.tickets;
create trigger tickets_welcome_on_entry
  after update on public.tickets
  for each row
  when (old.used_at is null and new.used_at is not null)
  execute function public.notify_welcome_on_entry();

-- Verification:
--   select tgname from pg_trigger where tgname = 'tickets_welcome_on_entry';
--   select user_email, title, body, created_at from public.notifications
--    where kind = 'welcome' order by created_at desc limit 5;
-- To dry-run it without a real scan, wrap a scan in a transaction and roll back:
--   begin; select * from public.scan_ticket('<entry code>', '<event id>', 'you@haddir.net');
--   select kind, title from public.notifications where kind = 'welcome' order by created_at desc limit 1;
--   rollback;
