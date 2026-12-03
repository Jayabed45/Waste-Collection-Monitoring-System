-- DANGER: Permanently deletes all application data and all Supabase Auth users.
-- This keeps the schema, migrations, functions, and storage configuration intact.
-- Run only in the intended development project from the Supabase SQL Editor.
-- Afterward, create/provision accounts again before signing in to the app.

begin;

truncate table
  public.collection_logs,
  public.truck_locations,
  public.notifications,
  public.collection_trips,
  public.assignments,
  public.schedules,
  public.routes,
  public.residences,
  public.push_tokens,
  public.announcements,
  public.trucks,
  public.areas,
  public.profiles
restart identity cascade;

do $$
begin
  if to_regclass('public.reports') is not null then
    execute 'truncate table public.reports cascade';
  end if;
end $$;

delete from auth.users;

commit;
