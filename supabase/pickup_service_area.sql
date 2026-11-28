-- Return the most specific visible active service area covering this pickup point.
create or replace function public.pickup_service_area(lng double precision, lat double precision)
returns uuid language sql stable security invoker set search_path = '' as $$
  select a.id from public.areas a
  where a.is_active and lng between -180 and 180 and lat between -90 and 90
    and extensions.st_covers(a.boundary, extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326))
  order by extensions.st_area(a.boundary), a.id limit 1
$$;
revoke all on function public.pickup_service_area(double precision,double precision) from public, anon;
grant execute on function public.pickup_service_area(double precision,double precision) to authenticated;
