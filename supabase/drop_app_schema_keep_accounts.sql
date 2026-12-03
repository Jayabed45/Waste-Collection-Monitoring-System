-- DESTRUCTIVE: removes the application's public tables, views, functions,
-- enum types, and app_private helpers so the app schema can be installed again.
-- Supabase-managed auth.users and installed extensions are NOT dropped.
-- Existing profile account roles/status are saved in a locked temporary backup
-- table. Run restore_profiles_after_fresh_schema.sql after reinstalling schema.

begin;

do $$
begin
  if to_regclass('public._reset_profiles_backup') is not null then
    raise exception 'public._reset_profiles_backup already exists. Finish or remove the previous reset backup before retrying.';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles was not found. This script expects an existing application schema.';
  end if;
end $$;

-- Preserve account identity, role, and status while public.profiles is rebuilt.
-- role/status are backed up as text so dropping their enum types will not drop
-- this backup table.
create table public._reset_profiles_backup as
select id, full_name, phone_number, avatar_url, role::text as role,
       status::text as status, created_at, updated_at
from public.profiles;
alter table public._reset_profiles_backup enable row level security;
revoke all on public._reset_profiles_backup from public, anon, authenticated;

-- Remove the trigger attached to the Supabase-managed auth.users table. The
-- application will recreate it as part of schema.sql.
drop trigger if exists create_waste_profile on auth.users;

drop view if exists public.admin_users cascade;

drop table if exists
  public.collection_logs,
  public.truck_locations,
  public.notifications,
  public.push_tokens,
  public.reports,
  public.announcements,
  public.collection_trips,
  public.assignments,
  public.schedules,
  public.routes,
  public.residences,
  public.trucks,
  public.areas,
  public.profiles
cascade;

-- Remove application RPCs not removed automatically with their tables.
do $$
declare
  app_function record;
begin
  for app_function in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname = any (array[
        'admin_city_households',
        'admin_residence_pin_lookup',
        'admin_delete_assignment',
        'area_outline',
        'collector_itinerary',
        'dashboard_totals',
        'pickup_service_area',
        'resident_schedule_collectors',
        'route_geojson',
        'set_account_access'
      ])
  loop
    execute format('drop function %s cascade', app_function.signature);
  end loop;
end $$;

drop schema if exists app_private cascade;

drop type if exists
  public.delivery_status,
  public.log_status,
  public.trip_status,
  public.schedule_status,
  public.truck_status,
  public.account_status,
  public.user_role
cascade;

commit;

-- Next: run schema.sql, then the fresh-install setup steps in DATABASE_RESET.md.
