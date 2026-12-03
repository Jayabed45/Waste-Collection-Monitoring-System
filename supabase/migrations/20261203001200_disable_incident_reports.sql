-- Disable resident/collector incident reports while preserving existing rows.
-- Collection outcome reports remain available through collection_trips and collection_logs.
begin;

drop function if exists public.admin_city_households(text, text);
create function public.admin_city_households(target_region text, target_city text)
returns table (
  id uuid, resident_name text, address text, latitude double precision, longitude double precision,
  barangay text
)
language sql stable security invoker set search_path = '' as $$
  select h.id, p.full_name::text, h.address, h.latitude::double precision, h.longitude::double precision,
         coalesce(nullif(trim(h.barangay), ''), a.name) as barangay
  from public.residences h
  left join public.areas a on a.id = h.area_id
  join public.profiles p on p.id = h.resident_id
  where (select app_private.active_role()) = 'admin'
    and p.role = 'resident' and p.status = 'active'
    and lower(trim(coalesce(nullif(trim(h.region), ''), a.province, ''))) = lower(trim(target_region))
    and (trim(target_city) = '' or lower(trim(coalesce(nullif(trim(h.city), ''), a.city, ''))) = lower(trim(target_city)))
  order by h.id
$$;
revoke all on function public.admin_city_households(text, text) from public, anon;
grant execute on function public.admin_city_households(text, text) to authenticated;

do $$
begin
  if to_regclass('public.reports') is not null then
    execute 'drop policy if exists report_read on public.reports';
    execute 'drop policy if exists report_create on public.reports';
    execute 'drop policy if exists report_resolve on public.reports';
    execute 'revoke all on table public.reports from public, anon, authenticated';
  end if;
end $$;

commit;
