-- HADDIR MIGRATION 15: a profile row from the first sign-in.
--
-- profiles is the table the dashboard lists and the row a role is attached to,
-- but until now a row was only created when somebody booked. A person who
-- signed in and never booked was invisible to the users screen and could not be
-- given a role. The row is now created on sign-in (lib/profile.ts), which means
-- it can exist before we know a phone number.
--
-- full_name is added here with "if not exists" because the live database has it
-- and the migration files do not: it was created in the dashboard, so a fresh
-- environment built from these files alone was missing the column the ticket
-- scan function and the users screen both read.

alter table public.profiles
  add column if not exists full_name text;

alter table public.profiles
  alter column phone drop not null;

alter table public.profiles
  drop constraint if exists profiles_phone_sudan_mobile_check;

alter table public.profiles
  add constraint profiles_phone_sudan_mobile_check
    check (phone is null or phone ~ '^249[0-9]{9}$');
