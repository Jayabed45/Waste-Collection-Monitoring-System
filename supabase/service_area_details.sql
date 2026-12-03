begin;
alter table public.areas
  add column if not exists city text,
  add column if not exists province text,
  add column if not exists locality text;
alter table public.areas drop constraint if exists areas_name_key;
create unique index if not exists areas_place_name_idx on public.areas
  (lower(trim(name)), lower(trim(coalesce(city,''))), lower(trim(coalesce(province,''))));

-- PostgREST computed field. Row visibility follows the areas select policy.
create or replace function public.area_outline(public.areas) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(extensions.st_asgeojson($1.boundary, 15)::jsonb,
                  '{"type":"MultiPolygon","coordinates":[]}'::jsonb)
$$;
grant execute on function public.area_outline(public.areas) to authenticated;
commit;
