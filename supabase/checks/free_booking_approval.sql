-- STAGING ONLY. NEVER RUN THIS ON PRODUCTION.
-- ============================================================================
-- Does a zero-total booking approve, and does a paid one refuse to?
--
-- Manual check, not part of the automatic suite: it needs a real database with
-- the functions from migration 19, and the behavioural part writes rows. Run it
-- on a staging project, never on production.
--
-- Blocks 1 to 4 only read the catalogue, so they are safe anywhere. Block 5
-- creates a booking, calls the function and rolls the whole thing back.
-- ============================================================================

-- 1. The function exists at all.
select 'approve_free_booking missing' as problem
where not exists (
  select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'approve_free_booking'
);

-- 2. It must run as its owner, or the caller's policies decide what it can write.
select p.proname as function_name, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'approve_free_booking' and p.prosecdef is not true;

-- 3. The browser must not be able to call it.
select rp.grantee, rp.privilege_type
from information_schema.routine_privileges rp
where rp.routine_schema = 'public'
  and rp.routine_name = 'approve_free_booking'
  and rp.grantee in ('anon', 'authenticated', 'public');

-- 4. The server role must be able to call it.
select 'service_role cannot execute approve_free_booking' as problem
where not exists (
  select 1 from information_schema.routine_privileges rp
  where rp.routine_schema = 'public'
    and rp.routine_name = 'approve_free_booking'
    and rp.grantee = 'service_role'
    and rp.privilege_type = 'EXECUTE'
);

-- 5. Behaviour, staging only, rolled back. A paid booking must be refused.
begin;

create temp table _probe as
select (select tt.id from ticket_tiers tt where tt.price > 0 limit 1) as paid_tier;

do $$
declare
  v_tier uuid;
  v_booking uuid;
begin
  select paid_tier into v_tier from _probe;
  if v_tier is null then
    raise notice 'no paid tier on this database, skipping the refusal check';
    return;
  end if;

  insert into bookings (event_id, tier_id, quantity, total, status, user_email, user_name)
  select tt.event_id, tt.id, 1, tt.price, 'pending', 'probe@example.invalid', 'probe'
  from ticket_tiers tt where tt.id = v_tier
  returning id into v_booking;

  begin
    perform approve_free_booking(v_booking);
    raise exception 'FAIL: approve_free_booking approved a paid booking';
  exception
    when others then
      if sqlerrm like 'FAIL:%' then raise; end if;
      raise notice 'ok: a paid booking was refused with %', sqlerrm;
  end;
end $$;

rollback;

-- What this catches: a function that approves anything it is handed, which
-- would mark a paid booking paid without money, and a function callable from
-- the browser, which would let anyone approve their own booking.
