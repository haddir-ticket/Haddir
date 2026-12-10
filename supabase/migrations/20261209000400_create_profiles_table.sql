create table public.profiles (
  user_id text primary key,
  phone text not null,
  updated_at timestamptz not null default now(),
  constraint profiles_phone_sudan_mobile_check
    check (phone ~ '^249[0-9]{9}$')
);

alter table public.profiles enable row level security;

revoke all on public.profiles from anon, authenticated;
grant all on public.profiles to service_role;
