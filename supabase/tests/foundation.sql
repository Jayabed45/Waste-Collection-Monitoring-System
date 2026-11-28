-- Run as the database owner against a disposable, migrated local database.
begin;
set local search_path = public, extensions, pg_catalog;
insert into auth.users(id,raw_user_meta_data) values
 ('10000000-0000-4000-8000-000000000001','{"role":"admin","status":"active"}'),
 ('10000000-0000-4000-8000-000000000002','{}'),
 ('10000000-0000-4000-8000-000000000003','{}');
do $$ begin
 if (select count(*) from profiles where id::text like '10000000-%' and role='resident' and status='pending')<>3 then
 raise exception 'Untrusted metadata affected role or approval'; end if;
end $$;
update profiles set status='active' where id::text like '10000000-%';
update profiles set role='collector' where id='10000000-0000-4000-8000-000000000002';
update profiles set role='admin' where id='10000000-0000-4000-8000-000000000003';
insert into areas(id,name,boundary) values
 ('20000000-0000-4000-8000-000000000001','Foundation test',st_geomfromtext('MULTIPOLYGON(((120 14,121 14,121 15,120 15,120 14)))',4326));
insert into routes(id,area_id,route_name) values
 ('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Test route');
insert into trucks(id,truck_number,plate_number,capacity_kg) values
 ('40000000-0000-4000-8000-000000000001','foundation-test','foundation-test',1000);
insert into schedules(id,route_id,collection_date,start_time,end_time,waste_type,created_by)
 values ('50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',current_date,'08:00','09:00','mixed','10000000-0000-4000-8000-000000000003');
insert into assignments(id,collector_id,truck_id,schedule_id,assigned_by) values
 ('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');
insert into collection_trips(id,assignment_id,collector_id,truck_id) values
 ('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001');
insert into truck_locations(truck_id,trip_id,latitude,longitude,accuracy,updated_at)
 select truck_id,id,14.5,120.5,10,now() from collection_trips where id='70000000-0000-4000-8000-000000000001';
insert into notifications(user_id,trip_id,title,message,type) values
 ('10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','Test','Test','proximity');
do $$ begin
 begin
  insert into notifications(user_id,trip_id,title,message,type) select user_id,trip_id,title,message,type from notifications where trip_id='70000000-0000-4000-8000-000000000001';
  raise exception 'Duplicate proximity insert allowed';
 exception when unique_violation then null; end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
 if exists(select from truck_locations) or exists(select from dashboard_totals()) then raise exception 'Unassigned resident access'; end if;
 begin
  update profiles set role='admin' where id=auth.uid();
  raise exception 'Role update allowed';
 exception when insufficient_privilege then null; end;
end $$;
insert into residences(resident_id,area_id,address,latitude,longitude) values
 (auth.uid(),'20000000-0000-4000-8000-000000000001','Test',14.5,120.5);
do $$ begin
 if not exists(select from truck_locations where trip_id='70000000-0000-4000-8000-000000000001') then raise exception 'Area tracking missing'; end if;
 if not exists(select from residences where extensions.st_dwithin(location,extensions.st_setsrid(extensions.st_makepoint(120.5,14.5),4326)::extensions.geography,1)) then raise exception 'Incorrect geography'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if not exists(select from assignments) or exists(select from notifications) then raise exception 'Collector isolation failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if not exists(select from admin_users) or not exists(select from dashboard_totals()) then raise exception 'Admin compatibility failed'; end if;
end $$;
reset role;
update profiles set status='suspended' where id='10000000-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin
 if exists(select from admin_users) or exists(select from dashboard_totals()) or exists(select from assignments) then raise exception 'Suspended admin access'; end if;
end $$;
rollback;
