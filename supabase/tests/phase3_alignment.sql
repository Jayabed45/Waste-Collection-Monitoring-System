-- Supabase SQL Editor on an isolated development database, after phase3_alignment.sql.
begin;
set local search_path = public, extensions, pg_catalog;

insert into auth.users(id, raw_user_meta_data, email_confirmed_at) values
  ('30000000-0000-4000-a000-000000000001', '{}', now()),
  ('30000000-0000-4000-a000-000000000002', '{}', now()),
  ('30000000-0000-4000-a000-000000000003', '{}', now());

update public.profiles set role = 'admin', status = 'active' where id = '30000000-0000-4000-a000-000000000001';
update public.profiles set role = 'collector', status = 'active' where id = '30000000-0000-4000-a000-000000000002';
update public.profiles set role = 'resident', status = 'active' where id = '30000000-0000-4000-a000-000000000003';

insert into public.areas(id, name, boundary) values
  ('31000000-0000-4000-a000-000000000001', 'Align Test Area', extensions.st_geomfromtext('MULTIPOLYGON(((120 14,121 14,121 15,120 15,120 14)))', 4326));
insert into public.routes(id, area_id, route_name) values
  ('32000000-0000-4000-a000-000000000001', '31000000-0000-4000-a000-000000000001', 'Align Test Route');
insert into public.trucks(id, truck_number, plate_number, capacity_kg) values
  ('33000000-0000-4000-a000-000000000001', 'TRK-ALIGN', 'ALIGN-01', 1500);
insert into public.schedules(id, route_id, collection_date, start_time, end_time, waste_type, created_by) values
  ('34000000-0000-4000-a000-000000000001', '32000000-0000-4000-a000-000000000001', current_date, '07:00', '09:00', 'Biodegradable', '30000000-0000-4000-a000-000000000001');
insert into public.assignments(id, collector_id, truck_id, schedule_id, assigned_by) values
  ('35000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000002', '33000000-0000-4000-a000-000000000001', '34000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001');
insert into public.residences(id, resident_id, area_id, address, latitude, longitude) values
  ('36000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000003', '31000000-0000-4000-a000-000000000001', '123 Align St', 14.5, 120.5);

-- Exercise collector flow as authenticated collector
set local role authenticated;
select set_config('request.jwt.claim.sub', '30000000-0000-4000-a000-000000000002', true);

insert into public.collection_trips(id, assignment_id, collector_id, truck_id, status)
values ('37000000-0000-4000-a000-000000000001', '35000000-0000-4000-a000-000000000001', auth.uid(), '33000000-0000-4000-a000-000000000001', 'active');

insert into public.truck_locations(truck_id, trip_id, latitude, longitude, accuracy, updated_at)
values ('33000000-0000-4000-a000-000000000001', '37000000-0000-4000-a000-000000000001', 14.51, 120.51, 8, now());

insert into public.collection_logs(trip_id, residence_id, status, remarks)
values ('37000000-0000-4000-a000-000000000001', '36000000-0000-4000-a000-000000000001', 'collected', 'Picked up');

update public.collection_trips set status = 'paused' where id = '37000000-0000-4000-a000-000000000001';
update public.collection_trips set status = 'completed', ended_at = now() where id = '37000000-0000-4000-a000-000000000001';

-- Exercise resident reading own collection log
select set_config('request.jwt.claim.sub', '30000000-0000-4000-a000-000000000003', true);
do $$ begin
  if not exists (select from public.collection_logs where residence_id = '36000000-0000-4000-a000-000000000001') then
    raise exception 'Resident collection log read failed';
  end if;
end $$;

rollback;
