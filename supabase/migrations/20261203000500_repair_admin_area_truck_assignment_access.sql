-- Restore database objects and admin access used by the Manage screens.
begin;

create or replace function public.area_outline(public.areas)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    extensions.st_asgeojson($1.boundary, 15)::jsonb,
    '{"type":"MultiPolygon","coordinates":[]}'::jsonb
  )
$$;
grant execute on function public.area_outline(public.areas) to authenticated;

alter table public.routes
  add column if not exists barangays text[] not null default '{}',
  add column if not exists route_path extensions.geometry(LineString, 4326);

create or replace function public.route_geojson(public.routes)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when $1.route_path is null then null
    else extensions.st_asgeojson($1.route_path, 15)::jsonb
  end
$$;
grant execute on function public.route_geojson(public.routes) to authenticated;

alter table public.areas enable row level security;
grant select, insert, update, delete on public.areas to authenticated;
drop policy if exists admin_manage on public.areas;
create policy admin_manage on public.areas
  for all to authenticated
  using ((select app_private.active_role()) = 'admin')
  with check ((select app_private.active_role()) = 'admin');

alter table public.routes enable row level security;
grant select, insert, update, delete on public.routes to authenticated;
drop policy if exists admin_manage on public.routes;
create policy admin_manage on public.routes
  for all to authenticated
  using ((select app_private.active_role()) = 'admin')
  with check ((select app_private.active_role()) = 'admin');

alter table public.trucks enable row level security;
grant select, insert, update, delete on public.trucks to authenticated;
drop policy if exists admin_manage on public.trucks;
create policy admin_manage on public.trucks
  for all to authenticated
  using ((select app_private.active_role()) = 'admin')
  with check ((select app_private.active_role()) = 'admin');

alter table public.assignments enable row level security;
grant select, insert, update, delete on public.assignments to authenticated;
drop policy if exists admin_manage on public.assignments;
create policy admin_manage on public.assignments
  for all to authenticated
  using ((select app_private.active_role()) = 'admin')
  with check ((select app_private.active_role()) = 'admin');

notify pgrst, 'reload schema';
commit;
