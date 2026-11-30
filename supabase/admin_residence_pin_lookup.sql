-- Apply after residence_recommendations_and_routes.sql.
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
