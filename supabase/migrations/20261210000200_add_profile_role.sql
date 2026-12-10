alter table public.profiles
  add column if not exists role text not null default 'customer';

alter table public.profiles
  alter column role set default 'customer';

update public.profiles
set role = 'customer'
where role is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_role_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_role_check
      check (role in ('customer', 'organizer', 'admin'));
  end if;
end
$$;

alter table public.profiles
  alter column role set not null;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant all on public.profiles to service_role;
