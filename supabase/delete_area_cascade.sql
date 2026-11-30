-- Permanently delete one service area and every record that depends on it.
-- Run this in the Supabase SQL editor as an administrator.
-- Replace the area name below before running.

begin;

do $$
declare
  target_area_name text := 'REPLACE-WITH-AREA-NAME';
  target_area uuid;
begin
  select id into target_area
  from public.areas
  where name = target_area_name;

  if target_area is null then
    raise exception 'Area "%" does not exist.', target_area_name;
  end if;

  -- Collection logs can reference either a residence or a trip in this area.
  delete from public.collection_logs l
  using public.residences r
  where l.residence_id = r.id and r.area_id = target_area;

  delete from public.collection_logs l
  using public.collection_trips t
  join public.assignments a on a.id = t.assignment_id
  join public.schedules s on s.id = a.schedule_id
  join public.routes rt on rt.id = s.route_id
  where l.trip_id = t.id and rt.area_id = target_area;

  -- Remove trip-related rows before deleting trips.
  delete from public.truck_locations tl
  using public.collection_trips t, public.assignments a, public.schedules s, public.routes rt
  where tl.trip_id = t.id and t.assignment_id = a.id and a.schedule_id = s.id
    and s.route_id = rt.id and rt.area_id = target_area;

  delete from public.notifications n
  using public.collection_trips t, public.assignments a, public.schedules s, public.routes rt
  where n.trip_id = t.id and t.assignment_id = a.id and a.schedule_id = s.id
    and s.route_id = rt.id and rt.area_id = target_area;

  delete from public.collection_trips t
  using public.assignments a, public.schedules s, public.routes rt
  where t.assignment_id = a.id and a.schedule_id = s.id and s.route_id = rt.id
    and rt.area_id = target_area;

  delete from public.assignments a
  using public.schedules s, public.routes rt
  where a.schedule_id = s.id and s.route_id = rt.id and rt.area_id = target_area;

  delete from public.schedules s
  using public.routes rt
  where s.route_id = rt.id and rt.area_id = target_area;

  delete from public.routes where area_id = target_area;
  delete from public.residences where area_id = target_area;
  delete from public.areas where id = target_area;
end $$;

commit;
