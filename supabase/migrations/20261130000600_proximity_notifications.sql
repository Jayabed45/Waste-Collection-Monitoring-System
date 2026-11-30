-- Queue one durable proximity notice per resident and active trip, and allow
-- residents to register their Expo push tokens for remote delivery.
begin;

grant insert(user_id, expo_push_token, platform), update(expo_push_token, platform, is_active)
  on public.push_tokens to authenticated;

drop policy if exists assignment_read on public.assignments;
create policy assignment_read on public.assignments for select to authenticated
  using (
    ((select app_private.active_role()) = 'collector' and collector_id = (select auth.uid()))
    or ((select app_private.active_role()) = 'resident' and app_private.can_read_schedule(schedule_id))
  );

drop policy if exists token_register on public.push_tokens;
create policy token_register on public.push_tokens for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select app_private.active_role()) = 'resident'
  );

drop policy if exists token_update on public.push_tokens;
create policy token_update on public.push_tokens for update to authenticated
  using (
    user_id = (select auth.uid())
    and (select app_private.active_role()) = 'resident'
  )
  with check (
    user_id = (select auth.uid())
    and (select app_private.active_role()) = 'resident'
  );

create or replace function app_private.queue_proximity_notice()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  service_area_id uuid;
  speed_kmh numeric;
begin
  select r.area_id into service_area_id
  from public.collection_trips t
  join public.assignments a on a.id = t.assignment_id
  join public.schedules s on s.id = a.schedule_id
  join public.routes r on r.id = s.route_id
  where t.id = new.trip_id and t.truck_id = new.truck_id and t.status = 'active';

  if service_area_id is null then
    return new;
  end if;

  -- Expo Location reports speed in meters per second. Use a conservative
  -- municipal collection speed when the truck is stopped or has no speed fix.
  speed_kmh := case when new.speed is not null and new.speed >= 1
    then least(new.speed * 3.6, 80)
    else 20
  end;

  with nearby as (
    select h.resident_id, extensions.st_distance(h.location, new.location) as distance_m
    from public.residences h
    join public.profiles p on p.id = h.resident_id
    where h.area_id = service_area_id
      and p.role = 'resident'
      and p.status = 'active'
      and extensions.st_dwithin(h.location, new.location, 2000)
  )
  insert into public.notifications(user_id, trip_id, title, message, type)
  select
    nearby.resident_id,
    new.trip_id,
    'Collection truck approaching',
    'The collection truck is ' ||
      case
        when nearby.distance_m < 1000 then round(nearby.distance_m)::integer::text || ' m away'
        else trim(to_char(nearby.distance_m / 1000, 'FM999990.0')) || ' km away'
      end ||
      '. Estimated arrival: about ' ||
      greatest(1, ceil((nearby.distance_m / 1000 / speed_kmh) * 60))::integer::text || ' min.',
    'proximity'
  from nearby
  on conflict (user_id, trip_id) where type = 'proximity' do nothing;

  return new;
end $$;

revoke all on function app_private.queue_proximity_notice() from public, anon, authenticated;
drop trigger if exists queue_proximity_notice on public.truck_locations;
create trigger queue_proximity_notice
  after insert or update of latitude, longitude, speed on public.truck_locations
  for each row execute function app_private.queue_proximity_notice();

do $$
begin
  if not exists (select from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

commit;
