-- Count only active routes whose active area still has a registered pickup point.
-- This keeps the dashboard current when a resident removes or moves a location,
-- while leaving old routes, schedules, and collection history intact.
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
