-- Migration: store region/city/barangay on residences for admin recommendations,
-- update admin_city_households to include unlinked residences (area_id is null),
-- and support multi-barangay + GeoJSON route_path on routes.

-- 1. Add optional location labels to residences
alter table public.residences
  add column if not exists region text,
  add column if not exists city text,
  add column if not exists barangay text;

grant insert(region, city, barangay), update(region, city, barangay)
  on public.residences to authenticated;

-- 2. Update admin_city_households to LEFT JOIN areas so residences with area_id = null
--    still appear when admin selects a region/city, and return barangay for filtering.
drop function if exists public.admin_city_households(text, text);

create or replace function public.admin_city_households(target_region text, target_city text)
returns table (
  id uuid, resident_name text, address text, latitude double precision, longitude double precision,
  waste_description text, image_url text, reported_at timestamptz, barangay text
)
language sql stable security invoker set search_path = '' as $$
  select h.id, p.full_name::text, h.address, h.latitude::double precision, h.longitude::double precision,
         w.description, w.image_url, w.created_at,
         coalesce(nullif(trim(h.barangay), ''), a.name) as barangay
  from public.residences h
  left join public.areas a on a.id = h.area_id
  join public.profiles p on p.id = h.resident_id
  left join lateral (
    select r.description, r.image_url, r.created_at
    from public.reports r
    where r.reported_by = p.id and r.category = 'Waste ready for pickup'
      and r.status in ('open','reviewing')
    order by r.created_at desc, r.id desc limit 1
  ) w on true
  where (select app_private.active_role()) = 'admin'
    and p.role = 'resident' and p.status = 'active'
    and lower(trim(coalesce(nullif(trim(h.region), ''), a.province, ''))) = lower(trim(target_region))
    and (trim(target_city) = '' or lower(trim(coalesce(nullif(trim(h.city), ''), a.city, ''))) = lower(trim(target_city)))
  order by h.id
$$;
revoke all on function public.admin_city_households(text, text) from public, anon;
grant execute on function public.admin_city_households(text, text) to authenticated;

-- 3. Multi-barangay list and GeoJSON helper on routes
alter table public.routes
  add column if not exists barangays text[] not null default '{}';

create or replace function public.route_geojson(public.routes) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when $1.route_path is null then null else extensions.st_asgeojson($1.route_path, 15)::jsonb end
$$;
grant execute on function public.route_geojson(public.routes) to authenticated;
