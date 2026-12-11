-- Haddir: a defined way for the server to approve a booking nobody reviews.
-- PREPARED ONLY. Run it in the Supabase SQL editor.
--
-- Why this exists
--   approve_booking(p_booking_id, p_reviewer) refuses a null reviewer, and that
--   is right: a human approval must name someone who is allowed to act on that
--   event. A free booking is approved by the server the moment it is made, and
--   there is no person to name. Passing an owner's email would record an action
--   a person did not take, so instead this is a separate, narrowly scoped
--   function for exactly that case.
--
--   It refuses any booking whose total is not zero (HDR07), so even a bug in the
--   route cannot use it to approve a paid booking. approve_booking and
--   can_act_on_event are untouched: human approvals still require a real,
--   event-scoped reviewer.
--
-- Assumes what is already live: public.bookings(total, status, booking_no,
-- user_email, tier_id), public.tickets(booking_id unique, ticket_no,
-- user_email, status), public.notifications(booking_id, kind, unique(booking_id,
-- kind), title, body, ticket_no, user_email).

create or replace function public.approve_free_booking(p_booking_id uuid)
returns table (out_booking_id uuid, out_ticket_no text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings;
  v_capacity int;
  v_reserved int;
  v_ticket_no text;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'الحجز غير موجود' using errcode = 'HDR05';
  end if;

  -- The one thing this function is allowed to do: approve a booking that costs
  -- nothing. Anything else goes through a human reviewer.
  if coalesce(v_booking.total, -1) <> 0 then
    raise exception 'الموافقة التلقائية للحجوزات المجانية فقط' using errcode = 'HDR07';
  end if;

  v_ticket_no := 'TKT-' || regexp_replace(coalesce(v_booking.booking_no, left(v_booking.id::text, 8)), '^HDR-', '');

  if v_booking.status = 'approved' then
    select coalesce(t.ticket_no, v_ticket_no) into v_ticket_no
    from public.tickets t where t.booking_id = v_booking.id;
    return query select v_booking.id, v_ticket_no;
    return;
  end if;

  -- Same capacity guard as approve_booking: pending already holds its stock, so
  -- this only fires if the capacity was lowered after the booking was made.
  if v_booking.tier_id is not null then
    select tt.ticket_count into v_capacity
    from public.ticket_tiers tt where tt.id = v_booking.tier_id for update;

    select coalesce(sum(b.quantity), 0) into v_reserved
    from public.bookings b
    where b.tier_id = v_booking.tier_id and b.status = 'approved' and b.id <> v_booking.id;

    if v_capacity is not null and v_reserved + v_booking.quantity > v_capacity then
      raise exception 'نفدت تذاكر هذه الفئة' using errcode = 'HDR01';
    end if;
  end if;

  update public.bookings set status = 'approved' where id = v_booking.id;

  insert into public.tickets (booking_id, ticket_no, user_email, status)
  values (v_booking.id, v_ticket_no, lower(coalesce(v_booking.user_email, '')), 'valid')
  on conflict (booking_id) do update
    set ticket_no = excluded.ticket_no,
        user_email = excluded.user_email,
        status = 'valid';

  insert into public.notifications (user_email, booking_id, kind, title, body, ticket_no)
  values (
    lower(coalesce(v_booking.user_email, '')), v_booking.id, 'accepted',
    'تم قبول الحجز', 'تم تأكيد حجزك بنجاح. تذكرتك جاهزة في تذاكري.', v_ticket_no
  )
  on conflict (booking_id, kind) do update
    set title = excluded.title,
        body = excluded.body,
        ticket_no = excluded.ticket_no;

  return query select v_booking.id, v_ticket_no;
end;
$$;

revoke all on function public.approve_free_booking(uuid) from public, anon, authenticated;
grant execute on function public.approve_free_booking(uuid) to service_role;
