-- Apply after service_area_details.sql, residence_recommendations_and_routes.sql,
-- and relax_residence_trigger.sql.
begin;

-- Administrative place names can be used for dispatch before a polygon is surveyed.
alter table public.areas alter column boundary drop not null;
create or replace function public.area_outline(public.areas) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(extensions.st_asgeojson($1.boundary, 15)::jsonb,
                  '{"type":"MultiPolygon","coordinates":[]}'::jsonb)
$$;

create or replace function app_private.prepare_residence_dispatch()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  place public.areas%rowtype;
begin
  if not exists (select from public.profiles where id = new.resident_id
                 and role = 'resident' and status = 'active') then
    return new;
  end if;

  if nullif(trim(new.region), '') is not null and nullif(trim(new.city), '') is not null
     and nullif(trim(new.barangay), '') is not null then
    insert into public.areas (province, city, name)
    values (trim(new.region), trim(new.city), trim(new.barangay))
    on conflict do nothing;

    select * into strict place from public.areas
    where lower(trim(name)) = lower(trim(new.barangay))
      and lower(trim(city)) = lower(trim(new.city))
      and lower(trim(province)) = lower(trim(new.region))
    for update;
    new.area_id := place.id;
  elsif new.area_id is not null then
    select * into place from public.areas where id = new.area_id for update;
  end if;

  -- Serialize starter-route creation on the area row. Honor existing routes,
  -- including routes an admin has deliberately deactivated.
  if place.is_active and not exists (select from public.routes where area_id = place.id) then
    insert into public.routes (area_id, route_name, barangays)
    values (place.id, concat_ws(' - ', place.name, place.city, place.province), array[place.name]);
  end if;
  return new;
end $$;
revoke all on function app_private.prepare_residence_dispatch() from public, anon, authenticated;

drop trigger if exists prepare_residence_dispatch on public.residences;
create trigger prepare_residence_dispatch before insert or update of resident_id, area_id, region, city, barangay
on public.residences for each row execute function app_private.prepare_residence_dispatch();

create or replace function app_private.prepare_approved_residence()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.residences set area_id = area_id where resident_id = new.id;
  return new;
end $$;
revoke all on function app_private.prepare_approved_residence() from public, anon, authenticated;
drop trigger if exists prepare_approved_residence on public.profiles;
create trigger prepare_approved_residence after update of status, role on public.profiles
for each row when (new.status = 'active' and new.role = 'resident'
  and (new.status is distinct from old.status or new.role is distinct from old.role))
execute function app_private.prepare_approved_residence();

-- Run the same provisioning for pins saved before installation.
update public.residences h set area_id = h.area_id
from public.profiles p where p.id = h.resident_id and p.role = 'resident' and p.status = 'active'
  and (h.area_id is not null or (nullif(trim(h.region), '') is not null
    and nullif(trim(h.city), '') is not null and nullif(trim(h.barangay), '') is not null));
commit;
