-- Migration: allow admin to link residences.area_id during auto-sync,
-- and restrict collector residence visibility & itinerary to pinned locations
-- registered by residences matching the assigned route's area or barangays.

begin;

-- 1. Allow admins to update residence area_id when auto-populating service areas
drop policy if exists residence_edit_admin on public.residences;
create policy residence_edit_admin on public.residences
  for update to authenticated
  using ((select app_private.active_role()) = 'admin')
  with check ((select app_private.active_role()) = 'admin');

-- 2. Collectors can read pinned residences in their assigned route's area or barangays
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
                  select 1
                  from unnest(r.barangays) as b
                  where lower(trim(b)) = lower(trim(residences.barangay))
                )
              )
            )
        )
      )
    )
  );

-- 3. Update collector_itinerary to only include pinned residence locations
create or replace function public.collector_itinerary(target_route uuid)
returns table(path jsonb, stop_ids uuid[])
language sql stable security invoker set search_path = public, extensions
as $$
  select
    st_asgeojson(r.route_path)::jsonb,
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
              select 1
              from unnest(r.barangays) as b
              where lower(trim(b)) = lower(trim(h.barangay))
            )
          )
        )
      order by
        case when r.route_path is not null then st_linelocatepoint(r.route_path, h.location::geometry) else 0 end,
        h.address,
        h.id
    )
  from public.routes r
  where r.id = target_route
$$;

commit;
