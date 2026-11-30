-- Allow an active collector trip to replace the truck's last location row
-- after a prior trip has ended. The new row must still belong to the caller's
-- active trip and the same truck.
begin;

create or replace function app_private.can_replace_truck_location(target_trip uuid, target_truck uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.collection_trips t
    where t.id = target_trip
      and t.truck_id = target_truck
      and (
        t.collector_id = (select auth.uid())
        or t.status in ('completed', 'cancelled')
      )
  )
$$;
revoke all on function app_private.can_replace_truck_location(uuid, uuid) from public, anon;
grant execute on function app_private.can_replace_truck_location(uuid, uuid) to authenticated;

drop policy if exists location_update on public.truck_locations;
create policy location_update on public.truck_locations for update to authenticated
  using (
    (select app_private.active_role()) = 'collector'
    and app_private.can_replace_truck_location(public.truck_locations.trip_id, public.truck_locations.truck_id)
  )
  with check (
    (select app_private.active_role()) = 'collector'
    and exists (
      select 1
      from public.collection_trips active_trip
      where active_trip.id = public.truck_locations.trip_id
        and active_trip.truck_id = public.truck_locations.truck_id
        and active_trip.collector_id = (select auth.uid())
        and active_trip.status = 'active'
    )
  );

commit;
