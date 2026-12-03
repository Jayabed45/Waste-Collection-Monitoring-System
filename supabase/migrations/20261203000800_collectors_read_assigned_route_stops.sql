-- Let collectors load pinned residences belonging to every barangay on their
-- assigned routes, including rows whose area_id has not been linked yet.
begin;

drop policy if exists residence_read on public.residences;
create policy residence_read on public.residences
  for select to authenticated
  using (
    (select app_private.active_role()) = 'admin'
    or ((select app_private.active_role()) = 'resident' and resident_id = (select auth.uid()))
    or (
      (select app_private.active_role()) = 'collector'
      and latitude is not null
      and longitude is not null
      and not (latitude = 0 and longitude = 0)
      and (
        app_private.can_read_area(area_id)
        or exists (
          select 1
          from public.assignments a
          join public.schedules s on s.id = a.schedule_id
          join public.routes r on r.id = s.route_id
          where a.collector_id = (select auth.uid())
            and (
              r.area_id = residences.area_id
              or (
                coalesce(trim(residences.barangay), '') <> ''
                and exists (
                  select 1 from unnest(r.barangays) as b
                  where lower(trim(b)) = lower(trim(residences.barangay))
                )
              )
            )
        )
      )
    )
  );

create or replace function public.collector_itinerary(target_route uuid)
returns table(path jsonb, stop_ids uuid[])
language sql stable security invoker set search_path = public, extensions
as $$
  select
    extensions.st_asgeojson(r.route_path)::jsonb,
    array(
      select h.id
      from public.residences h
      where h.latitude is not null
        and h.longitude is not null
        and not (h.latitude = 0 and h.longitude = 0)
        and (
          h.area_id = r.area_id
          or (
            coalesce(trim(h.barangay), '') <> ''
            and exists (
              select 1 from unnest(r.barangays) as b
              where lower(trim(b)) = lower(trim(h.barangay))
            )
          )
        )
      order by
        case when r.route_path is not null
          then extensions.st_linelocatepoint(r.route_path, h.location::geometry) else 0 end,
        h.address,
        h.id
    )
  from public.routes r
  where r.id = target_route
$$;
revoke all on function public.collector_itinerary(uuid) from public, anon;
grant execute on function public.collector_itinerary(uuid) to authenticated;

-- Residents can read schedules for any barangay on a multi-area route.
create or replace function app_private.can_read_schedule(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select case app_private.active_role()
    when 'admin' then true
    when 'collector' then exists (
      select 1 from public.assignments a where a.collector_id = auth.uid() and a.schedule_id = target
    )
    when 'resident' then exists (
      select 1
      from public.schedules s
      join public.routes r on r.id = s.route_id
      join public.residences h on h.resident_id = auth.uid()
      left join public.areas home_area on home_area.id = h.area_id
      where s.id = target
        and (h.area_id = r.area_id or exists (
          select 1 from unnest(r.barangays) as route_area(name)
          where lower(trim(route_area.name)) = lower(trim(coalesce(nullif(trim(h.barangay), ''), home_area.name, '')))
        ))
    )
    else false
  end
$$;
grant execute on function app_private.can_read_schedule(uuid) to authenticated;

create or replace function public.resident_schedule_collectors()
returns table(schedule_id uuid, collector_names text[])
language sql stable security definer set search_path = '' as $$
  select s.id,
    array_agg(distinct coalesce(nullif(btrim(p.full_name), ''), 'Collector')
      order by coalesce(nullif(btrim(p.full_name), ''), 'Collector'))
  from public.residences h
  left join public.areas home_area on home_area.id = h.area_id
  join public.routes r on (r.area_id = h.area_id or exists (
    select 1 from unnest(r.barangays) as route_area(name)
    where lower(trim(route_area.name)) = lower(trim(coalesce(nullif(trim(h.barangay), ''), home_area.name, '')))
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

create or replace function app_private.queue_proximity_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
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
  if service_area_id is null then return new; end if;
  speed_kmh := case when new.speed is not null and new.speed >= 1
    then least(new.speed * 3.6, 80) else 20 end;

  with nearby as (
    select h.resident_id, extensions.st_distance(h.location, new.location) as distance_m
    from public.residences h
    join public.profiles p on p.id = h.resident_id
    join public.collection_trips t on t.id = new.trip_id
    join public.assignments a on a.id = t.assignment_id
    join public.schedules s on s.id = a.schedule_id
    join public.routes route on route.id = s.route_id
    where (h.area_id = service_area_id or (
        coalesce(trim(h.barangay), '') <> ''
        and exists (select 1 from unnest(route.barangays) as route_area(name)
          where lower(trim(route_area.name)) = lower(trim(h.barangay)))
      ))
      and p.role = 'resident' and p.status = 'active'
      and extensions.st_dwithin(h.location, new.location, 2000)
  )
  insert into public.notifications(user_id, trip_id, title, message, type)
  select nearby.resident_id, new.trip_id, 'Collection truck approaching',
    'The collection truck is ' || case
      when nearby.distance_m < 1000 then round(nearby.distance_m)::integer::text || ' m away'
      else trim(to_char(nearby.distance_m / 1000, 'FM999990.0')) || ' km away' end ||
    '. Estimated arrival: about ' || greatest(1, ceil((nearby.distance_m / 1000 / speed_kmh) * 60))::integer::text || ' min.',
    'proximity'
  from nearby
  on conflict (user_id, trip_id) where type = 'proximity' do nothing;
  return new;
end $$;
revoke all on function app_private.queue_proximity_notice() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
