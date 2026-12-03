-- Destructive reset of application data while retaining every user account.
-- Preserves auth.users and public.profiles (admin, collector, and resident accounts).
-- Clears operational records, resident locations, areas, routes, trucks, reports,
-- notifications, push tokens, and announcements. The admin_users object is a view.
-- Run manually in the intended Supabase project only.

begin;

delete from public.truck_locations;
delete from public.collection_logs;
delete from public.notifications;
delete from public.collection_trips;
delete from public.assignments;
delete from public.schedules;
do $$
begin
  if to_regclass('public.reports') is not null then
    execute 'delete from public.reports';
  end if;
end $$;
delete from public.announcements;
delete from public.push_tokens;
delete from public.residences;
delete from public.routes;
delete from public.trucks;
delete from public.areas;

-- Deliberately retain all rows in public.profiles and auth.users.

commit;

select role, count(*) as accounts_preserved
from public.profiles
group by role
order by role;
