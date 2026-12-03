-- Apply after phase3_alignment.sql and the assigned-route residence policy.
-- Caller RLS controls route and residence visibility.
create or replace function public.collector_itinerary(target_route uuid)
returns table(path jsonb, stop_ids uuid[])
language sql stable security invoker set search_path = public, extensions
as $$
  select extensions.st_asgeojson(r.route_path)::jsonb,
    array(
      select h.id
      from public.residences h
      where h.latitude is not null and h.longitude is not null
        and not (h.latitude = 0 and h.longitude = 0)
        and (h.area_id = r.area_id or (
          coalesce(trim(h.barangay), '') <> ''
          and exists (
            select 1 from unnest(r.barangays) as b
            where lower(trim(b)) = lower(trim(h.barangay))
          )
        ))
      order by case when r.route_path is not null
        then extensions.st_linelocatepoint(r.route_path, h.location::geometry) else 0 end,
        h.address, h.id
    )
  from public.routes r where r.id = target_route
$$;
revoke all on function public.collector_itinerary(uuid) from public, anon;
grant execute on function public.collector_itinerary(uuid) to authenticated;

do $$
begin
  if not exists (select from pg_publication where pubname='supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (select from pg_publication_tables where pubname='supabase_realtime'
                 and schemaname='public' and tablename='truck_locations') then
    alter publication supabase_realtime add table public.truck_locations;
  end if;
end $$;
