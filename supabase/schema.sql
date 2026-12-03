-- Run once in the SQL Editor of a fresh Supabase project.
begin;
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
grant usage on schema extensions to authenticated;
set local search_path = public, extensions, pg_catalog;
create schema if not exists app_private;
revoke all on schema app_private from public, anon;
grant usage on schema app_private to authenticated;
create type public.user_role as enum ('admin', 'resident', 'collector');
create type public.account_status as enum ('pending', 'active', 'inactive', 'suspended');
create type public.truck_status as enum ('available', 'maintenance', 'retired');
create type public.schedule_status as enum ('scheduled', 'cancelled', 'completed');
create type public.trip_status as enum ('active', 'paused', 'completed', 'cancelled');
create type public.log_status as enum ('collected', 'missed', 'skipped');
create type public.delivery_status as enum ('queued', 'submitted', 'delivered', 'failed');
create type public.report_status as enum ('open', 'reviewing', 'resolved', 'closed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', phone_number text, avatar_url text,
  role public.user_role not null default 'resident',
  status public.account_status not null default 'pending',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create function app_private.init_profile() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end $$;
create trigger create_waste_profile after insert on auth.users for each row execute function app_private.init_profile();
insert into public.profiles(id,full_name) select id,coalesce(raw_user_meta_data->>'full_name','') from auth.users on conflict(id) do nothing;
create view public.admin_users with (security_invoker=true) as
select id as user_id from public.profiles where role='admin' and status='active' and id=(select auth.uid());

create table public.areas (
  id uuid primary key default gen_random_uuid(), name text not null unique check(trim(name)<>''), description text,
  city text, province text, locality text,
  boundary extensions.geometry(MultiPolygon,4326) check(boundary is null or (extensions.st_isvalid(boundary) and not extensions.st_isempty(boundary))),
  center_latitude double precision check(center_latitude is null or center_latitude between -90 and 90),
  center_longitude double precision check(center_longitude is null or center_longitude between -180 and 180),
  created_by uuid references public.profiles(id) on delete set null,
  is_active boolean not null default true, created_at timestamptz not null default now()
);
create table public.residences (
  id uuid primary key default gen_random_uuid(), resident_id uuid not null unique references public.profiles(id) on delete cascade,
  area_id uuid references public.areas(id), address text not null check(trim(address)<>''),
  region text, city text, barangay text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  location extensions.geography(Point,4326) generated always as
    (extensions.st_setsrid(extensions.st_makepoint(longitude,latitude),4326)::extensions.geography) stored, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.trucks (
  id uuid primary key default gen_random_uuid(), truck_number text not null unique check(trim(truck_number)<>''), plate_number text not null unique check(trim(plate_number)<>''),
  capacity_kg numeric not null check(capacity_kg>0 and capacity_kg<'Infinity'::numeric),
  status public.truck_status not null default 'available', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  area_id uuid not null references public.areas(id),
  created_by uuid references public.profiles(id) on delete set null,
  route_name text not null check(trim(route_name)<>''),
  barangays text[] not null default '{}',
  route_path extensions.geometry(LineString,4326),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.schedules (
  id uuid primary key default gen_random_uuid(), route_id uuid not null references public.routes(id), collection_date date not null,
  start_time time not null, end_time time not null check(end_time>start_time), waste_type text not null default 'Unspecified' check(trim(waste_type)<>''),
  status public.schedule_status not null default 'scheduled', created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create unique index schedules_one_scheduled_slot
  on public.schedules(route_id,collection_date,start_time)
  where status = 'scheduled';
create table public.assignments (
  id uuid primary key default gen_random_uuid(), collector_id uuid not null references public.profiles(id), truck_id uuid not null references public.trucks(id),
  schedule_id uuid not null references public.schedules(id), assigned_by uuid not null references public.profiles(id),
  assigned_at timestamptz not null default now(), unique(schedule_id,collector_id), unique(schedule_id,truck_id),
  unique(id,collector_id,truck_id)
);
create table public.collection_trips (
  id uuid primary key default gen_random_uuid(), assignment_id uuid not null unique, collector_id uuid not null, truck_id uuid not null,
  foreign key(assignment_id,collector_id,truck_id) references public.assignments(id,collector_id,truck_id),
  started_at timestamptz not null default now(), ended_at timestamptz, status public.trip_status not null default 'active',
  check((status in ('completed','cancelled')) = (ended_at is not null)), check(ended_at>=started_at), unique(id,truck_id)
);
create unique index one_open_trip_per_truck on public.collection_trips(truck_id) where ended_at is null;
create unique index one_open_trip_per_collector on public.collection_trips(collector_id) where ended_at is null;
create function app_private.complete_schedule_on_trip_done()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.status='completed' and old.status is distinct from 'completed' then
   update public.schedules s set status='completed'
   from public.assignments a where a.id=new.assignment_id and s.id=a.schedule_id and s.status='scheduled';
 end if;
 return new;
end $$;
revoke all on function app_private.complete_schedule_on_trip_done() from public,anon,authenticated;
create trigger complete_schedule_on_trip_done after update of status on public.collection_trips
for each row execute function app_private.complete_schedule_on_trip_done();

create table public.truck_locations (
  truck_id uuid primary key references public.trucks(id), trip_id uuid not null,
  foreign key(trip_id,truck_id) references public.collection_trips(id,truck_id),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  location extensions.geography(Point,4326) generated always as
    (extensions.st_setsrid(extensions.st_makepoint(longitude,latitude),4326)::extensions.geography) stored, speed double precision check(speed>=0 and speed<'Infinity'), heading double precision check(heading>=0 and heading<360),
  accuracy double precision not null check(accuracy between 0 and 100), updated_at timestamptz not null default clock_timestamp()
);
create table public.collection_logs (
  id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.collection_trips(id), residence_id uuid references public.residences(id) on delete set null,
  residence_address text,
  status public.log_status not null, remarks text, collected_at timestamptz not null default now(), unique(trip_id,residence_id)
);
create table public.push_tokens (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  expo_push_token text not null unique check(trim(expo_push_token)<>''), platform text not null check(platform in ('android','ios')),
  is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  schedule_id uuid references public.schedules(id) on delete set null,
  trip_id uuid references public.collection_trips(id),
  assignment_id uuid references public.assignments(id) on delete set null,
  title text not null, message text not null, type text not null, delivery_status public.delivery_status not null default 'queued',
  is_read boolean not null default false, sent_at timestamptz, created_at timestamptz not null default now(), check(type<>'proximity' or trip_id is not null)
);
create unique index one_proximity_notice on public.notifications(user_id,trip_id) where type='proximity';
create unique index one_schedule_notice on public.notifications(user_id,schedule_id) where type='schedule' and schedule_id is not null;
create unique index one_trip_started_notice on public.notifications(user_id,trip_id) where type='trip_started' and trip_id is not null;
create unique index one_assignment_notice on public.notifications(user_id,assignment_id) where type='assignment' and assignment_id is not null;
create unique index one_admin_trip_started_notice on public.notifications(user_id,trip_id) where type='admin_trip_started' and trip_id is not null;
create unique index one_admin_trip_completed_notice on public.notifications(user_id,trip_id) where type='admin_trip_completed' and trip_id is not null;
create table public.reports (
  id uuid primary key default gen_random_uuid(), reported_by uuid not null default auth.uid() references public.profiles(id), category text not null check(trim(category)<>''),
  description text not null check(trim(description)<>''), image_url text, status public.report_status not null default 'open',
  resolved_by uuid references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.announcements (
  id uuid primary key default gen_random_uuid(), title text not null check(trim(title)<>''), content text not null check(trim(content)<>''), created_by uuid not null references public.profiles(id),
  published_at timestamptz, is_published boolean not null default false, created_at timestamptz not null default now(), check(not is_published or published_at is not null)
);

create function public.area_outline(public.areas) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(extensions.st_asgeojson($1.boundary, 15)::jsonb,
                  '{"type":"MultiPolygon","coordinates":[]}'::jsonb)
$$;
grant execute on function public.area_outline(public.areas) to authenticated;

create function public.route_geojson(public.routes) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when $1.route_path is null then null else extensions.st_asgeojson($1.route_path, 15)::jsonb end
$$;
grant execute on function public.route_geojson(public.routes) to authenticated;

create function app_private.touch_updated_at() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
create trigger touch_profiles before update on public.profiles for each row execute function app_private.touch_updated_at();
create trigger touch_residences before update on public.residences for each row execute function app_private.touch_updated_at();
create trigger touch_trucks before update on public.trucks for each row execute function app_private.touch_updated_at();
create trigger touch_push_tokens before update on public.push_tokens for each row execute function app_private.touch_updated_at();
create trigger touch_reports before update on public.reports for each row execute function app_private.touch_updated_at();
create index areas_boundary_gist on public.areas using gist(boundary);
create index routes_route_path_gist on public.routes using gist(route_path);
create index residences_location_gist on public.residences using gist(location);
create index truck_locations_location_gist on public.truck_locations using gist(location);
create index residences_area_id_idx on public.residences(area_id);
create index routes_area_id_idx on public.routes(area_id);
create index schedules_collection_date_idx on public.schedules(collection_date);
create index schedules_created_by_idx on public.schedules(created_by);
create index assignments_collector_id_idx on public.assignments(collector_id);
create index assignments_truck_id_idx on public.assignments(truck_id);
create index assignments_assigned_by_idx on public.assignments(assigned_by);
create index collection_trips_collector_id_idx on public.collection_trips(collector_id);
create index collection_trips_truck_id_idx on public.collection_trips(truck_id);
create index truck_locations_trip_id_idx on public.truck_locations(trip_id);
create index collection_logs_residence_id_idx on public.collection_logs(residence_id);
create index notifications_user_id_idx on public.notifications(user_id);
create index notifications_trip_id_idx on public.notifications(trip_id);
create index push_tokens_user_id_idx on public.push_tokens(user_id);
create index reports_reported_by_idx on public.reports(reported_by);
create index reports_resolved_by_idx on public.reports(resolved_by);
create index announcements_created_by_idx on public.announcements(created_by);
alter table public.profiles enable row level security;
alter table public.areas enable row level security;
alter table public.residences enable row level security;
alter table public.trucks enable row level security;
alter table public.routes enable row level security;
alter table public.schedules enable row level security;
alter table public.assignments enable row level security;
alter table public.collection_trips enable row level security;
alter table public.truck_locations enable row level security;
alter table public.collection_logs enable row level security;
alter table public.push_tokens enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.announcements enable row level security;
revoke all on public.profiles, public.areas, public.residences, public.trucks, public.routes, public.schedules, public.assignments, public.collection_trips, public.truck_locations, public.collection_logs, public.push_tokens, public.notifications, public.reports, public.announcements, public.admin_users from public, anon, authenticated;
-- The manage-users Edge Function uses the server-only service_role to create
-- collector profiles and their in-app account notifications.
grant select, insert, update, delete on public.profiles, public.notifications to service_role;
grant select, update on public.push_tokens to service_role;
revoke all on all functions in schema app_private from public, anon, authenticated;

-- These lookups run with a fixed search path, bind the caller to auth.uid(),
-- and avoid recursive policies between profiles, residences and assignments.
create function app_private.active_role() returns public.user_role language sql stable security definer set search_path='' as $$
 select role from public.profiles where id=(select auth.uid()) and status='active'
$$;
create function app_private.can_read_area(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case app_private.active_role()
 when 'admin' then true
 when 'resident' then exists(select from public.residences where resident_id=auth.uid() and area_id=target)
 when 'collector' then exists(select from public.assignments a join public.schedules s on s.id=a.schedule_id
 join public.routes r on r.id=s.route_id where a.collector_id=auth.uid() and r.area_id=target)
 else false end
$$;
create function app_private.can_read_schedule(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select case app_private.active_role()
 when 'admin' then true
 when 'collector' then exists(select from public.assignments where collector_id=auth.uid() and schedule_id=target)
 when 'resident' then exists(select from public.schedules s join public.routes r on r.id=s.route_id
 join public.residences h on h.resident_id=auth.uid()
 left join public.areas home_area on home_area.id=h.area_id
 where s.id=target and (h.area_id=r.area_id or exists(
   select 1 from unnest(r.barangays) as route_area(name)
   where lower(trim(route_area.name))=lower(trim(coalesce(nullif(trim(h.barangay),''),home_area.name,'')))
 )))
 else false end
$$;
create function public.resident_schedule_collectors()
returns table(schedule_id uuid, collector_names text[])
language sql stable security definer set search_path = '' as $$
 select s.id,
   array_agg(distinct coalesce(nullif(btrim(p.full_name), ''), 'Collector')
     order by coalesce(nullif(btrim(p.full_name), ''), 'Collector'))
 from public.residences h
 left join public.areas home_area on home_area.id=h.area_id
 join public.routes r on (r.area_id=h.area_id or exists(
   select 1 from unnest(r.barangays) as route_area(name)
   where lower(trim(route_area.name))=lower(trim(coalesce(nullif(trim(h.barangay),''),home_area.name,'')))
 ))
 join public.schedules s on s.route_id = r.id
 join public.assignments a on a.schedule_id = s.id
 join public.profiles p on p.id = a.collector_id and p.role = 'collector'
 where h.resident_id = (select auth.uid())
   and (select app_private.active_role()) = 'resident'
 group by s.id
$$;
revoke all on function public.resident_schedule_collectors() from public, anon;
grant execute on function public.resident_schedule_collectors() to authenticated;
create function app_private.can_read_live_trip(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.collection_trips t join public.assignments a on a.id=t.assignment_id
 where t.id=target and t.status='active' and app_private.can_read_schedule(a.schedule_id))
$$;

-- Enforce invariants even for server-side writes.
create function app_private.validate_residence() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.profiles where id=new.resident_id and role='resident') then
   raise exception 'Residence requires a valid resident account' using errcode='23514';
 end if;
 return new;
end $$;
create trigger validate_residence before insert or update on public.residences for each row execute function app_private.validate_residence();

create function app_private.validate_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.profiles where id=new.collector_id and role='collector' and status='active') then
  raise exception 'Assignment requires an active collector' using errcode='23514';
 end if;
 return new;
end $$;
create trigger validate_assignment before insert or update on public.assignments for each row execute function app_private.validate_assignment();

create function app_private.validate_location() returns trigger language plpgsql security definer set search_path='' as $$
declare
 trip public.collection_trips%rowtype;
 database_time timestamptz;
begin
 select * into trip from public.collection_trips
 where id=new.trip_id and truck_id=new.truck_id and status='active' for share;
 if not found then
  raise exception 'Location requires an active trip for this truck' using errcode='23514';
 end if;
 database_time := clock_timestamp();
 if tg_op='UPDATE' then
  new.updated_at := greatest(database_time,trip.started_at+interval '1 microsecond',old.updated_at+interval '1 microsecond');
 else
  new.updated_at := greatest(database_time,trip.started_at+interval '1 microsecond');
 end if;
 return new;
end $$;
create trigger validate_location before insert or update on public.truck_locations for each row execute function app_private.validate_location();

create function app_private.queue_proximity_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 service_area_id uuid;
 speed_kmh numeric;
begin
 select r.area_id into service_area_id
 from public.collection_trips t
 join public.assignments a on a.id=t.assignment_id
 join public.schedules s on s.id=a.schedule_id
 join public.routes r on r.id=s.route_id
 where t.id=new.trip_id and t.truck_id=new.truck_id and t.status='active';
 if service_area_id is null then return new; end if;
 speed_kmh := case when new.speed is not null and new.speed>=1 then least(new.speed*3.6,80) else 20 end;

 with nearby as (
   select h.resident_id,extensions.st_distance(h.location,new.location) as distance_m
   from public.residences h
   join public.profiles p on p.id=h.resident_id
   join public.collection_trips t on t.id=new.trip_id
   join public.assignments a on a.id=t.assignment_id
   join public.schedules s on s.id=a.schedule_id
   join public.routes route on route.id=s.route_id
   where (h.area_id=service_area_id or (
       coalesce(trim(h.barangay),'')<>'' and exists (
         select 1 from unnest(route.barangays) as route_area(name)
         where lower(trim(route_area.name))=lower(trim(h.barangay))
       )
     )) and p.role='resident' and p.status='active'
     and extensions.st_dwithin(h.location,new.location,2000)
 )
 insert into public.notifications(user_id,trip_id,title,message,type)
 select nearby.resident_id,new.trip_id,'Collection truck approaching',
   'The collection truck is ' || case
     when nearby.distance_m<1000 then round(nearby.distance_m)::integer::text || ' m away'
     else trim(to_char(nearby.distance_m/1000,'FM999990.0')) || ' km away' end ||
   '. Estimated arrival: about ' || greatest(1,ceil((nearby.distance_m/1000/speed_kmh)*60))::integer::text || ' min.',
   'proximity'
 from nearby
 on conflict (user_id,trip_id) where type='proximity' do nothing;
 return new;
end $$;
create trigger queue_proximity_notice after insert or update of latitude,longitude,speed on public.truck_locations
for each row execute function app_private.queue_proximity_notice();

create function app_private.queue_schedule_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 route_label text;
begin
 if new.status <> 'scheduled' then return new; end if;

 select coalesce(nullif(trim(rt.route_name),''), ar.name)
 into route_label
 from public.routes rt
 join public.areas ar on ar.id=rt.area_id
 where rt.id=new.route_id;
 if route_label is null then return new; end if;

 insert into public.notifications(user_id,schedule_id,title,message,type)
 select p.id,new.id,'Collection scheduled',
   format('Hello %s, waste collection is scheduled for %s between %s and %s on %s. Please have your waste ready for pickup.',
     coalesce(nullif(trim(p.full_name),''),'Resident'),
     to_char(new.collection_date,'FMDay, FMMonth DD, YYYY'),
     to_char(new.start_time,'FMHH12:MI AM'),
     to_char(new.end_time,'FMHH12:MI AM'),
     route_label),
   'schedule'
 from public.routes rt
 join public.residences h on (
   h.area_id=rt.area_id
   or (coalesce(trim(h.barangay),'')<>'' and exists (
     select 1 from unnest(coalesce(rt.barangays,array[]::text[])) as route_area(name)
     where lower(trim(route_area.name))=lower(trim(h.barangay))
   ))
 )
 join public.profiles p on p.id=h.resident_id and p.role='resident' and p.status='active'
 where rt.id=new.route_id
 on conflict (user_id,schedule_id) where type='schedule' and schedule_id is not null do nothing;

 return new;
end $$;
revoke all on function app_private.queue_schedule_notice() from public,anon,authenticated;
create trigger queue_schedule_notice after insert on public.schedules
for each row execute function app_private.queue_schedule_notice();

create function app_private.queue_trip_started_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 route_id uuid;
 route_area_id uuid;
 route_label text;
 collector_label text;
begin
 if new.status <> 'active' then return new; end if;

 select rt.id,rt.area_id,coalesce(nullif(trim(rt.route_name),''),ar.name),
   coalesce(nullif(trim(collector.full_name),''),'your collector')
 into route_id,route_area_id,route_label,collector_label
 from public.assignments a
 join public.schedules s on s.id=a.schedule_id
 join public.routes rt on rt.id=s.route_id
 join public.areas ar on ar.id=rt.area_id
 join public.profiles collector on collector.id=new.collector_id
 where a.id=new.assignment_id;
 if route_id is null or route_area_id is null or route_label is null then return new; end if;

 insert into public.notifications(user_id,trip_id,title,message,type)
 select p.id,new.id,'Collection has started',
   format('Hello %s, %s has started the waste collection route for %s. Please have your waste ready for pickup.',
     coalesce(nullif(trim(p.full_name),''),'Resident'),collector_label,route_label),
   'trip_started'
 from public.routes rt
 join public.residences h on (
   h.area_id=rt.area_id
   or (coalesce(trim(h.barangay),'')<>'' and exists (
     select 1 from unnest(coalesce(rt.barangays,array[]::text[])) as route_area(name)
     where lower(trim(route_area.name))=lower(trim(h.barangay))
   ))
 )
 join public.profiles p on p.id=h.resident_id and p.role='resident' and p.status='active'
 where rt.id=route_id
 on conflict (user_id,trip_id) where type='trip_started' and trip_id is not null do nothing;

 return new;
end $$;
revoke all on function app_private.queue_trip_started_notice() from public,anon,authenticated;
create trigger queue_trip_started_notice after insert on public.collection_trips
for each row execute function app_private.queue_trip_started_notice();

create function app_private.queue_collector_assignment_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare collector_name text; route_name text; truck_name text; scheduled_date date; start_at time; end_at time;
begin
 select coalesce(nullif(trim(p.full_name),''),'Collector'),coalesce(nullif(trim(rt.route_name),''),ar.name),
   tr.truck_number,s.collection_date,s.start_time,s.end_time
 into collector_name,route_name,truck_name,scheduled_date,start_at,end_at
 from public.schedules s join public.routes rt on rt.id=s.route_id
 join public.areas ar on ar.id=rt.area_id join public.trucks tr on tr.id=new.truck_id
 join public.profiles p on p.id=new.collector_id where s.id=new.schedule_id;
 if route_name is null then return new; end if;
 insert into public.notifications(user_id,assignment_id,title,message,type)
 values(new.collector_id,new.id,'New collection assignment',
   format('Hello %s, you were assigned to %s on %s from %s to %s with truck %s.',collector_name,route_name,
     to_char(scheduled_date,'FMDay, FMMonth DD, YYYY'),to_char(start_at,'FMHH12:MI AM'),
     to_char(end_at,'FMHH12:MI AM'),coalesce(truck_name,'your assigned truck')),'assignment')
 on conflict(user_id,assignment_id) where type='assignment' and assignment_id is not null do nothing;
 return new;
end $$;
revoke all on function app_private.queue_collector_assignment_notice() from public,anon,authenticated;
create trigger queue_collector_assignment_notice after insert or update of collector_id,truck_id,schedule_id
on public.assignments for each row execute function app_private.queue_collector_assignment_notice();

create function app_private.queue_admin_trip_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare notice_type text; notice_title text; collector_name text; route_name text; truck_name text; scheduled_date date;
begin
 if tg_op='INSERT' and new.status='active' then
   notice_type:='admin_trip_started'; notice_title:='Collection trip started';
 elsif tg_op='UPDATE' and old.status is distinct from new.status and new.status='completed' then
   notice_type:='admin_trip_completed'; notice_title:='Collection trip completed';
 else return new; end if;
 select coalesce(nullif(trim(p.full_name),''),'Collector'),coalesce(nullif(trim(rt.route_name),''),ar.name),
   tr.truck_number,s.collection_date
 into collector_name,route_name,truck_name,scheduled_date
 from public.assignments a join public.schedules s on s.id=a.schedule_id
 join public.routes rt on rt.id=s.route_id join public.areas ar on ar.id=rt.area_id
 join public.trucks tr on tr.id=new.truck_id join public.profiles p on p.id=new.collector_id
 where a.id=new.assignment_id;
 if route_name is null then return new; end if;
 if notice_type='admin_trip_started' then
   insert into public.notifications(user_id,trip_id,title,message,type)
   select p.id,new.id,notice_title,format('%s started %s on %s using truck %s.',collector_name,route_name,
     to_char(scheduled_date,'FMDay, FMMonth DD, YYYY'),coalesce(truck_name,'a truck')),notice_type
   from public.profiles p where p.role='admin' and p.status='active'
   on conflict(user_id,trip_id) where type='admin_trip_started' and trip_id is not null do nothing;
 else
   insert into public.notifications(user_id,trip_id,title,message,type)
   select p.id,new.id,notice_title,format('%s completed %s using truck %s.',collector_name,route_name,
     coalesce(truck_name,'a truck')),notice_type
   from public.profiles p where p.role='admin' and p.status='active'
   on conflict(user_id,trip_id) where type='admin_trip_completed' and trip_id is not null do nothing;
 end if;
 return new;
end $$;
revoke all on function app_private.queue_admin_trip_notice() from public,anon,authenticated;
create trigger queue_admin_trip_notice after insert or update of status on public.collection_trips
for each row execute function app_private.queue_admin_trip_notice();

create function app_private.queue_admin_missed_stop_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare collector_name text; location_name text;
begin
 if new.status not in ('missed','skipped') then return new; end if;
 if tg_op='UPDATE' and old.status=new.status then return new; end if;
 select coalesce(nullif(trim(p.full_name),''),'Collector'),coalesce(nullif(trim(new.residence_address),''),'a pickup location')
 into collector_name,location_name from public.collection_trips t join public.profiles p on p.id=t.collector_id
 where t.id=new.trip_id;
 if collector_name is null then return new; end if;
 insert into public.notifications(user_id,trip_id,title,message,type)
 select p.id,new.trip_id,initcap(new.status::text)||' pickup stop',
   format('%s recorded a %s pickup at %s.',collector_name,new.status::text,location_name),'admin_stop_outcome'
 from public.profiles p where p.role='admin' and p.status='active';
 return new;
end $$;
revoke all on function app_private.queue_admin_missed_stop_notice() from public,anon,authenticated;
create trigger queue_admin_missed_stop_notice after insert or update of status on public.collection_logs
for each row execute function app_private.queue_admin_missed_stop_notice();

grant select on public.admin_users to authenticated;
grant select on public.profiles,public.areas,public.residences,public.trucks,public.routes,public.schedules,public.assignments,public.collection_trips,public.truck_locations,public.collection_logs,public.push_tokens,public.notifications,public.reports,public.announcements to authenticated;

create policy profile_read on public.profiles for select to authenticated using
 (id=(select auth.uid()) or (select app_private.active_role())='admin');
grant update(full_name,phone_number,avatar_url) on public.profiles to authenticated;
create policy profile_edit on public.profiles for update to authenticated using
 (id=(select auth.uid()) and (select app_private.active_role()) is not null);


grant insert,update,delete on public.areas to authenticated;
create policy admin_manage on public.areas for all to authenticated using ((select app_private.active_role())='admin')
 with check ((select app_private.active_role())='admin');
grant insert,update,delete on public.trucks to authenticated;
create policy admin_manage on public.trucks for all to authenticated using ((select app_private.active_role())='admin')
 with check ((select app_private.active_role())='admin');
grant insert,update,delete on public.routes to authenticated;
create policy admin_manage on public.routes for all to authenticated using ((select app_private.active_role())='admin')
 with check ((select app_private.active_role())='admin');
grant insert,update,delete on public.schedules to authenticated;
create policy admin_manage on public.schedules for all to authenticated using ((select app_private.active_role())='admin')
 with check ((select app_private.active_role())='admin');
grant insert,update,delete on public.assignments to authenticated;
create policy admin_manage on public.assignments for all to authenticated using ((select app_private.active_role())='admin')
 with check ((select app_private.active_role())='admin');
grant insert,update,delete on public.announcements to authenticated;
create policy admin_manage on public.announcements for all to authenticated using ((select app_private.active_role())='admin')
 with check ((select app_private.active_role())='admin');
create policy service_areas on public.areas for select to authenticated using
 ((is_active and (select app_private.active_role())='resident') or app_private.can_read_area(id));

create function public.pickup_service_area(lng double precision, lat double precision)
returns uuid language sql stable security invoker set search_path = '' as $$
 select a.id from public.areas a
 where a.is_active and lng between -180 and 180 and lat between -90 and 90
   and extensions.st_covers(a.boundary, extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326))
 order by extensions.st_area(a.boundary), a.id limit 1
$$;
revoke all on function public.pickup_service_area(double precision,double precision) from public,anon;
grant execute on function public.pickup_service_area(double precision,double precision) to authenticated;

create policy route_read on public.routes for select to authenticated using (
 ((select app_private.active_role())='resident' and app_private.can_read_area(area_id)) or
 exists(select from public.schedules s where s.route_id=routes.id and app_private.can_read_schedule(s.id)));
create policy schedule_read on public.schedules for select to authenticated using (app_private.can_read_schedule(id));
create policy assignment_read on public.assignments for select to authenticated using
 ((collector_id=(select auth.uid()) and (select app_private.active_role())='collector') or
  ((select app_private.active_role())='resident' and app_private.can_read_schedule(schedule_id)));
create policy truck_read on public.trucks for select to authenticated using
 (exists(select from public.assignments a where a.truck_id=trucks.id and a.collector_id=(select auth.uid())));
create policy residence_read on public.residences for select to authenticated using
 ((select app_private.active_role())='admin'
  or ((select app_private.active_role())='resident' and resident_id=(select auth.uid()))
  or ((select app_private.active_role())='collector'
    and latitude is not null and longitude is not null
    and not (latitude=0 and longitude=0)
    and (
      app_private.can_read_area(area_id)
      or exists (
        select 1 from public.assignments a
        join public.schedules s on s.id=a.schedule_id
        join public.routes r on r.id=s.route_id
        where a.collector_id=(select auth.uid())
          and (r.area_id=residences.area_id or (
            coalesce(trim(residences.barangay),'')<>''
            and exists (select 1 from unnest(r.barangays) b where lower(trim(b))=lower(trim(residences.barangay)))
          ))
      )
    )));
grant insert(resident_id,area_id,address,region,city,barangay,latitude,longitude),update(area_id,address,region,city,barangay,latitude,longitude) on public.residences to authenticated;
grant delete on public.residences to authenticated;
create policy residence_create on public.residences for insert to authenticated with check
 (resident_id=(select auth.uid()) and (select app_private.active_role())='resident');
create policy residence_edit on public.residences for update to authenticated using
 (resident_id=(select auth.uid()) and (select app_private.active_role())='resident');
create policy residence_delete on public.residences for delete to authenticated using
 (resident_id=(select auth.uid()) and (select app_private.active_role())='resident');

create function public.admin_city_households(target_region text, target_city text)
returns table (
 id uuid, resident_name text, address text, latitude double precision, longitude double precision,
 waste_description text, image_url text, reported_at timestamptz, barangay text
)
language sql stable security invoker set search_path = '' as $$
 select h.id, p.full_name::text, h.address, h.latitude::double precision, h.longitude::double precision,
   w.description, w.image_url, w.created_at,
   coalesce(nullif(trim(h.barangay),''),a.name) as barangay
 from public.residences h
 left join public.areas a on a.id=h.area_id
 join public.profiles p on p.id=h.resident_id
 left join lateral (
   select r.description,r.image_url,r.created_at from public.reports r
   where r.reported_by=p.id and r.category='Waste ready for pickup' and r.status in ('open','reviewing')
   order by r.created_at desc,r.id desc limit 1
 ) w on true
 where (select app_private.active_role())='admin'
   and p.role='resident' and p.status='active'
   and lower(trim(coalesce(nullif(trim(h.region),''),a.province,'')))=lower(trim(target_region))
   and (trim(target_city)='' or lower(trim(coalesce(nullif(trim(h.city),''),a.city,'')))=lower(trim(target_city)))
 order by h.id
$$;
revoke all on function public.admin_city_households(text,text) from public,anon;
grant execute on function public.admin_city_households(text,text) to authenticated;

create function public.collector_itinerary(target_route uuid)
returns table(path jsonb, stop_ids uuid[])
language sql stable security invoker set search_path = public, extensions as $$
 select extensions.st_asgeojson(r.route_path)::jsonb,
   array(
     select h.id from public.residences h
     where h.latitude is not null and h.longitude is not null and not (h.latitude=0 and h.longitude=0)
       and (h.area_id=r.area_id or (
         coalesce(trim(h.barangay),'')<>''
         and exists (select 1 from unnest(r.barangays) b where lower(trim(b))=lower(trim(h.barangay)))
       ))
     order by case when r.route_path is not null
       then extensions.st_linelocatepoint(r.route_path,h.location::geometry) else 0 end,
       h.address,h.id
   )
 from public.routes r where r.id=target_route
$$;
revoke all on function public.collector_itinerary(uuid) from public,anon;
grant execute on function public.collector_itinerary(uuid) to authenticated;

grant insert(assignment_id,collector_id,truck_id,status),update(status,ended_at) on public.collection_trips to authenticated;
create policy trip_read on public.collection_trips for select to authenticated using
 ((select app_private.active_role())='admin' or ((select app_private.active_role())='collector' and collector_id=(select auth.uid()))
 or ((select app_private.active_role())='resident' and app_private.can_read_live_trip(id)));
create policy trip_insert on public.collection_trips for insert to authenticated with check
 ((select app_private.active_role())='collector' and collector_id=(select auth.uid()) and exists(select from public.assignments a where a.id=assignment_id and a.collector_id=(select auth.uid()) and a.truck_id=truck_id));
create policy trip_update on public.collection_trips for update to authenticated using
 ((select app_private.active_role())='collector' and collector_id=(select auth.uid())) with check
 ((select app_private.active_role())='collector' and collector_id=(select auth.uid()));
grant insert(truck_id,trip_id,latitude,longitude,speed,heading,accuracy,updated_at),update(truck_id,trip_id,latitude,longitude,speed,heading,accuracy,updated_at) on public.truck_locations to authenticated;
create policy location_read on public.truck_locations for select to authenticated using
 ((select app_private.active_role())='admin' or app_private.can_read_live_trip(trip_id));
create policy location_write on public.truck_locations for insert to authenticated with check
 ((select app_private.active_role())='collector' and exists(select from public.collection_trips t where t.id=trip_id and t.truck_id=truck_id and t.collector_id=(select auth.uid()) and t.status='active'));
create policy location_update on public.truck_locations for update to authenticated using
 ((select app_private.active_role())='collector' and exists(select from public.collection_trips t where t.id=trip_id and t.truck_id=truck_id and t.collector_id=(select auth.uid()) and t.status='active')) with check
 ((select app_private.active_role())='collector' and exists(select from public.collection_trips t where t.id=trip_id and t.truck_id=truck_id and t.collector_id=(select auth.uid()) and t.status='active'));
grant insert(trip_id,residence_id,residence_address,status,remarks),update(trip_id,residence_id,residence_address,status,remarks,collected_at) on public.collection_logs to authenticated;
create policy log_read on public.collection_logs for select to authenticated using
 ((select app_private.active_role())='admin' or exists(select from public.collection_trips t where t.id=trip_id and t.collector_id=(select auth.uid())) or ((select app_private.active_role())='resident' and exists(select from public.residences r where r.id=residence_id and r.resident_id=(select auth.uid()))));
create policy log_write on public.collection_logs for insert to authenticated with check
 ((select app_private.active_role())='collector' and exists(select from public.collection_trips t where t.id=trip_id and t.collector_id=(select auth.uid()) and t.status in ('active','paused')));
create policy log_update on public.collection_logs for update to authenticated using
 ((select app_private.active_role())='collector' and exists(select from public.collection_trips t where t.id=trip_id and t.collector_id=(select auth.uid()) and t.status in ('active','paused'))) with check
 ((select app_private.active_role())='collector' and exists(select from public.collection_trips t where t.id=trip_id and t.collector_id=(select auth.uid()) and t.status in ('active','paused')));
create policy token_read on public.push_tokens for select to authenticated using
 (user_id=(select auth.uid()) and (select app_private.active_role()) is not null);
grant insert(user_id,expo_push_token,platform),update(expo_push_token,platform,is_active) on public.push_tokens to authenticated;
create policy token_register on public.push_tokens for insert to authenticated with check
 (user_id=(select auth.uid()) and (select app_private.active_role()) is not null);
create policy token_update on public.push_tokens for update to authenticated using
 (user_id=(select auth.uid()) and (select app_private.active_role()) is not null) with check
 (user_id=(select auth.uid()) and (select app_private.active_role()) is not null);
create function public.register_push_token(token_value text,platform_value text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or app_private.active_role() is null then
   raise exception 'An active signed-in account is required to register push notifications.';
 end if;
 if token_value is null or trim(token_value)='' then raise exception 'A push token is required.'; end if;
 if platform_value not in ('ios','android') then raise exception 'Unsupported push platform.'; end if;
 insert into public.push_tokens(user_id,expo_push_token,platform,is_active)
 values(auth.uid(),trim(token_value),platform_value,true)
 on conflict(expo_push_token) do update set user_id=excluded.user_id,platform=excluded.platform,is_active=true;
end $$;
revoke all on function public.register_push_token(text,text) from public,anon;
grant execute on function public.register_push_token(text,text) to authenticated;
create policy notice_read on public.notifications for select to authenticated using
 (user_id=(select auth.uid()) and (select app_private.active_role()) is not null);
grant update(is_read) on public.notifications to authenticated;
create policy notice_mark on public.notifications for update to authenticated using
 (user_id=(select auth.uid()) and (select app_private.active_role()) is not null);
create policy report_read on public.reports for select to authenticated using
 ((select app_private.active_role())='admin' or (reported_by=(select auth.uid()) and (select app_private.active_role()) is not null));
grant insert(category,description,image_url),update(status,resolved_by) on public.reports to authenticated;
create policy report_create on public.reports for insert to authenticated with check
 (reported_by=(select auth.uid()) and (select app_private.active_role()) is not null);
create policy report_resolve on public.reports for update to authenticated using ((select app_private.active_role())='admin');
create policy announcement_read on public.announcements for select to authenticated using
 (is_published and published_at<=now() and (select app_private.active_role()) is not null);

revoke all on all functions in schema app_private from public,anon,authenticated;
grant execute on function app_private.active_role(),app_private.can_read_area(uuid),app_private.can_read_schedule(uuid),
 app_private.can_read_live_trip(uuid) to authenticated;
create or replace function public.dashboard_totals()
returns table(today bigint,residents bigint,routes bigint,active bigint)
language sql stable security invoker set search_path='' as $$
 select (select count(*) from public.collection_logs where status='collected' and
 (collected_at at time zone 'Asia/Manila')::date=(now() at time zone 'Asia/Manila')::date),
 (select count(*) from public.profiles where role='resident' and status='active'),
 (select count(*) from public.routes rt
   join public.areas a on a.id=rt.area_id
   where rt.is_active and a.is_active and exists (
     select 1 from public.residences r
     where r.area_id=a.id and not (r.latitude=0 and r.longitude=0)
   )),
 (select count(*) from public.collection_trips where status='active')
 where (select app_private.active_role())='admin'
$$;
revoke all on function public.dashboard_totals() from public, anon;
grant execute on function public.dashboard_totals() to authenticated;

create function public.admin_delete_assignment(target_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if (select app_private.active_role()) is distinct from 'admin'::public.user_role then
   raise exception 'Administrator access required' using errcode='42501';
 end if;
 delete from public.truck_locations tl using public.collection_trips t
 where tl.trip_id=t.id and t.assignment_id=target_id;
 delete from public.collection_logs cl using public.collection_trips t
 where cl.trip_id=t.id and t.assignment_id=target_id;
 update public.notifications n set trip_id=null
 from public.collection_trips t
 where n.trip_id=t.id and t.assignment_id=target_id and n.type<>'proximity';
 delete from public.notifications n using public.collection_trips t
 where n.trip_id=t.id and t.assignment_id=target_id and n.type='proximity';
 delete from public.collection_trips where assignment_id=target_id;
 delete from public.assignments where id=target_id;
end $$;
revoke all on function public.admin_delete_assignment(uuid) from public,anon;
grant execute on function public.admin_delete_assignment(uuid) to authenticated;
do $$
begin
 if not exists (select from pg_publication where pubname='supabase_realtime') then
   create publication supabase_realtime;
 end if;
 if not exists (select from pg_publication_tables where pubname='supabase_realtime'
                and schemaname='public' and tablename='notifications') then
   alter publication supabase_realtime add table public.notifications;
 end if;
 if not exists (select from pg_publication_tables where pubname='supabase_realtime'
                and schemaname='public' and tablename='schedules') then
   alter publication supabase_realtime add table public.schedules;
 end if;
 if not exists (select from pg_publication_tables where pubname='supabase_realtime'
                and schemaname='public' and tablename='assignments') then
   alter publication supabase_realtime add table public.assignments;
 end if;
end $$;
commit;

