-- Keep collector stop logs inside the service area(s) of the trip's assigned route.
begin;

create or replace function app_private.can_log_residence(target_trip uuid, target_residence uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.collection_trips t
    join public.assignments a on a.id = t.assignment_id
    join public.schedules s on s.id = a.schedule_id
    join public.routes r on r.id = s.route_id
    join public.residences h on h.id = target_residence
    where t.id = target_trip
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
  )
$$;
revoke all on function app_private.can_log_residence(uuid, uuid) from public, anon;
grant execute on function app_private.can_log_residence(uuid, uuid) to authenticated;

drop policy if exists log_write on public.collection_logs;
create policy log_write on public.collection_logs for insert to authenticated with check (
  (select app_private.active_role()) = 'collector'
  and exists (
    select 1 from public.collection_trips t
    where t.id = trip_id and t.collector_id = (select auth.uid()) and t.status in ('active', 'paused')
  )
  and app_private.can_log_residence(trip_id, residence_id)
);

drop policy if exists log_update on public.collection_logs;
create policy log_update on public.collection_logs for update to authenticated
  using (
    (select app_private.active_role()) = 'collector'
    and exists (
      select 1 from public.collection_trips t
      where t.id = trip_id and t.collector_id = (select auth.uid()) and t.status in ('active', 'paused')
    )
    and app_private.can_log_residence(trip_id, residence_id)
  )
  with check (
    (select app_private.active_role()) = 'collector'
    and exists (
      select 1 from public.collection_trips t
      where t.id = trip_id and t.collector_id = (select auth.uid()) and t.status in ('active', 'paused')
    )
    and app_private.can_log_residence(trip_id, residence_id)
  );

commit;
