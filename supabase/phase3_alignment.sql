-- Run once in the Supabase SQL Editor after schema.sql and phase2_auth.sql.
-- Aligns RLS policies and column grants for collector trip operations,
-- live GPS location updates, stop collection logs, and resident pickup history.
begin;

-- 1. Collectors can read residences located in service areas of routes assigned to them.
grant select on public.residences to authenticated;
drop policy if exists residence_read on public.residences;
create policy residence_read on public.residences for select to authenticated using (
  (select app_private.active_role()) = 'admin'
  or ((select app_private.active_role()) = 'resident' and resident_id = (select auth.uid()))
  or ((select app_private.active_role()) = 'collector' and app_private.can_read_area(area_id))
);

-- 2. Collectors can start, pause, resume, and complete trips for their own assignments.
grant usage on schema app_private to authenticated;
grant execute on function app_private.active_role(), app_private.can_read_area(uuid), app_private.can_read_schedule(uuid), app_private.can_read_live_trip(uuid) to authenticated;
grant select, insert (assignment_id, collector_id, truck_id, status) on public.collection_trips to authenticated;
grant update (status, ended_at) on public.collection_trips to authenticated;

drop policy if exists trip_insert on public.collection_trips;
create policy trip_insert on public.collection_trips for insert to authenticated with check (
  (select app_private.active_role()) = 'collector'
  and collector_id = (select auth.uid())
  and exists (
    select 1 from public.assignments a
    where a.id = collection_trips.assignment_id
      and a.collector_id = (select auth.uid())
      and a.truck_id = collection_trips.truck_id
  )
);

drop policy if exists trip_update on public.collection_trips;
create policy trip_update on public.collection_trips for update to authenticated
  using ((select app_private.active_role()) = 'collector' and collector_id = (select auth.uid()))
  with check ((select app_private.active_role()) = 'collector' and collector_id = (select auth.uid()));

-- 3. Collectors can publish live GPS locations for their active trips.
grant select,
      insert (truck_id, trip_id, latitude, longitude, speed, heading, accuracy, updated_at),
      update (truck_id, trip_id, latitude, longitude, speed, heading, accuracy, updated_at)
  on public.truck_locations to authenticated;

drop policy if exists location_read on public.truck_locations;
create policy location_read on public.truck_locations for select to authenticated using (
  (select app_private.active_role()) = 'admin'
  or exists (
    select 1 from public.collection_trips t
    where t.id = trip_id and t.collector_id = (select auth.uid())
  )
  or app_private.can_read_live_trip(trip_id)
);

drop policy if exists location_write on public.truck_locations;
create policy location_write on public.truck_locations for insert to authenticated with check (
  (select app_private.active_role()) = 'collector'
  and exists (
    select from public.collection_trips t
    where t.id = trip_id and t.truck_id = truck_id and t.collector_id = (select auth.uid()) and t.status = 'active'
  )
);

drop policy if exists location_update on public.truck_locations;
create policy location_update on public.truck_locations for update to authenticated
  using (
    (select app_private.active_role()) = 'collector'
    and exists (
      select from public.collection_trips t
      where t.id = trip_id and t.truck_id = truck_id and t.collector_id = (select auth.uid()) and t.status = 'active'
    )
  )
  with check (
    (select app_private.active_role()) = 'collector'
    and exists (
      select from public.collection_trips t
      where t.id = trip_id and t.truck_id = truck_id and t.collector_id = (select auth.uid()) and t.status = 'active'
    )
  );

-- 4. Collectors can log stop pickups; residents can read logs for their own residence.
grant select, insert (trip_id, residence_id, status, remarks) on public.collection_logs to authenticated;
grant update (trip_id, residence_id, status, remarks, collected_at) on public.collection_logs to authenticated;

drop policy if exists log_read on public.collection_logs;
create policy log_read on public.collection_logs for select to authenticated using (
  (select app_private.active_role()) = 'admin'
  or exists (
    select from public.collection_trips t
    where t.id = trip_id and t.collector_id = (select auth.uid())
  )
  or (
    (select app_private.active_role()) = 'resident'
    and exists (
      select from public.residences r
      where r.id = residence_id and r.resident_id = (select auth.uid())
    )
  )
);

drop policy if exists log_write on public.collection_logs;
create policy log_write on public.collection_logs for insert to authenticated with check (
  (select app_private.active_role()) = 'collector'
  and exists (
    select from public.collection_trips t
    where t.id = trip_id and t.collector_id = (select auth.uid()) and t.status in ('active', 'paused')
  )
);

drop policy if exists log_update on public.collection_logs;
create policy log_update on public.collection_logs for update to authenticated
  using (
    (select app_private.active_role()) = 'collector'
    and exists (
      select from public.collection_trips t
      where t.id = trip_id and t.collector_id = (select auth.uid()) and t.status in ('active', 'paused')
    )
  )
  with check (
    (select app_private.active_role()) = 'collector'
    and exists (
      select from public.collection_trips t
      where t.id = trip_id and t.collector_id = (select auth.uid()) and t.status in ('active', 'paused')
    )
  );

-- 5. Keep admin report resolution explicit with check.
drop policy if exists report_resolve on public.reports;
create policy report_resolve on public.reports for update to authenticated
  using ((select app_private.active_role()) = 'admin')
  with check ((select app_private.active_role()) = 'admin');

-- 6. Auto-complete the schedule when its collection trip is completed, freeing the collector & truck for reassignment.
create or replace function app_private.complete_schedule_on_trip_done()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    update public.schedules s
    set status = 'completed'
    from public.assignments a
    where a.id = new.assignment_id
      and s.id = a.schedule_id
      and s.status = 'scheduled';
  end if;
  return new;
end $$;

drop trigger if exists complete_schedule_on_trip_done on public.collection_trips;
create trigger complete_schedule_on_trip_done
  after update of status on public.collection_trips
  for each row execute function app_private.complete_schedule_on_trip_done();

-- 7. Allow active admins to remove an assignment even if it has completed trip logs.
create or replace function public.admin_delete_assignment(target_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select app_private.active_role()) is distinct from 'admin'::public.user_role then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  delete from public.truck_locations tl
  using public.collection_trips t
  where tl.trip_id = t.id and t.assignment_id = target_id;

  delete from public.collection_logs cl
  using public.collection_trips t
  where cl.trip_id = t.id and t.assignment_id = target_id;

  update public.notifications n
  set trip_id = null
  from public.collection_trips t
  where n.trip_id = t.id and t.assignment_id = target_id and n.type <> 'proximity';

  delete from public.notifications n
  using public.collection_trips t
  where n.trip_id = t.id and t.assignment_id = target_id and n.type = 'proximity';

  delete from public.collection_trips where assignment_id = target_id;
  delete from public.assignments where id = target_id;
end $$;

revoke all on function public.admin_delete_assignment(uuid) from public, anon;
grant execute on function public.admin_delete_assignment(uuid) to authenticated;

commit;
