-- Six stored roles. The owner and the administrative supervisor share one
-- dashboard; the only difference (a supervisor cannot change the owner's role)
-- is enforced in the app, not in the schema.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'profiles_role_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles drop constraint profiles_role_check;
  end if;
end $$;

update public.profiles set role = 'owner' where role = 'admin';

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('customer', 'owner', 'admin_supervisor', 'event_supervisor', 'organizer', 'advertiser'));
