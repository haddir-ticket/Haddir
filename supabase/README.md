# Database

Migrations live in `migrations/` and are run by hand in the Supabase SQL editor,
in filename order. Each one is written to be safe to run twice.

## The rule for new tables

**A new table ships with row-level security and its policies in the same
migration file that creates it.**

```sql
create table public.thing (...);

alter table public.thing enable row level security;

create policy "customers read their own things" on public.thing
  for select to authenticated
  using (lower(user_email) = lower(coalesce(auth.jwt() ->> 'email', '')));
```

Why it is a rule and not a preference: the anon key ships in the browser bundle,
so a public table without RLS is readable by anyone who opens the site. A table
with RLS on and no policy is readable by nobody, which shows up as a screen that
silently returns nothing. Both mistakes are invisible in a 300-line migration
unless the two lines sit next to the create table, where the person reviewing
the diff is looking.

A table the app only touches from the server (service-role key) needs no policy.
Say so in the same file, and the check accepts it:

```sql
-- server-only: things
create table public.things (...);
alter table public.things enable row level security;
```

## The two checks

```bash
npm run check:rls
```
Reads the migration files and fails on a table without RLS, and on a table added
after this rule that has no policy and no `-- server-only:` line. It needs no
database and no keys, so it can run before anything is applied.

`checks/rls_coverage.sql` is the other half: paste it into the Supabase SQL
editor to see what the live database actually has, table by table, with a
verdict of `ok`, `server-only` or `FAIL: readable by anyone with the anon key`.

Run the first before merging a migration, the second after applying one.

## What the files do not cover yet

`notifications` and `tickets` exist in the live database but no migration
creates them: they were made in the dashboard, and the migration files only
alter them. The same is true of `profiles.full_name`, which migration 16 adds
with `if not exists` so a fresh environment stops missing it.

That is the reason the rule above is enforced against the files and checked
against the database: the files are the plan, the database is the truth, and
today they are not the same thing. `checks/rls_coverage.sql` is what catches a
table that only ever existed in the dashboard.
