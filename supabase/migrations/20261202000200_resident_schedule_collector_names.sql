-- Let residents see only the names of collectors assigned to schedules in
-- their own registered service area, without exposing other profile fields.
begin;

create or replace function public.resident_schedule_collectors()
returns table(schedule_id uuid, collector_names text[])
language sql stable security definer set search_path = '' as $$
  select s.id,
    array_agg(distinct coalesce(nullif(btrim(p.full_name), ''), 'Collector')
      order by coalesce(nullif(btrim(p.full_name), ''), 'Collector'))
  from public.residences h
  join public.routes r on r.area_id = h.area_id
  join public.schedules s on s.route_id = r.id
  join public.assignments a on a.schedule_id = s.id
  join public.profiles p on p.id = a.collector_id and p.role = 'collector'
  where h.resident_id = (select auth.uid())
    and (select app_private.active_role()) = 'resident'
  group by s.id
$$;

revoke all on function public.resident_schedule_collectors() from public, anon;
grant execute on function public.resident_schedule_collectors() to authenticated;

commit;
