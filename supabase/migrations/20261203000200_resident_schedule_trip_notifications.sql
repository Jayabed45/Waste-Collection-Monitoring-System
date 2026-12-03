-- Create one in-app notice per resident when a schedule is added and when
-- its assigned collector starts the route.
begin;

grant select, update on public.notifications, public.push_tokens to service_role;

alter table public.notifications
  add column if not exists schedule_id uuid references public.schedules(id) on delete set null;

create unique index if not exists one_schedule_notice
  on public.notifications(user_id,schedule_id)
  where type='schedule' and schedule_id is not null;
create unique index if not exists one_trip_started_notice
  on public.notifications(user_id,trip_id)
  where type='trip_started' and trip_id is not null;

create or replace function app_private.queue_schedule_notice()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 route_label text;
begin
 if new.status <> 'scheduled' then return new; end if;

 select coalesce(nullif(trim(rt.route_name),''),ar.name)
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
drop trigger if exists queue_schedule_notice on public.schedules;
create trigger queue_schedule_notice after insert on public.schedules
for each row execute function app_private.queue_schedule_notice();

create or replace function app_private.queue_trip_started_notice()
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
drop trigger if exists queue_trip_started_notice on public.collection_trips;
create trigger queue_trip_started_notice after insert on public.collection_trips
for each row execute function app_private.queue_trip_started_notice();

commit;
