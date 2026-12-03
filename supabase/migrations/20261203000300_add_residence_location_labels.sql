-- Add location labels required by residence registration and area synchronization.
begin;

-- Existing projects may not have applied service_area_details.sql yet.
alter table public.areas
  add column if not exists city text,
  add column if not exists province text,
  add column if not exists locality text;

alter table public.residences
  add column if not exists region text,
  add column if not exists city text,
  add column if not exists barangay text;

-- Grant the authenticated resident the columns used by the registration form.
-- RLS still limits inserts and updates to the resident's own row.
grant select on public.residences to authenticated;
grant insert(resident_id, area_id, address, region, city, barangay, latitude, longitude),
  update(area_id, address, region, city, barangay, latitude, longitude)
  on public.residences to authenticated;

update public.residences as residence
set
  region = coalesce(nullif(trim(residence.region), ''), area.province),
  city = coalesce(nullif(trim(residence.city), ''), area.city),
  barangay = coalesce(nullif(trim(residence.barangay), ''), area.name)
from public.areas as area
where area.id = residence.area_id
  and (
    nullif(trim(residence.region), '') is null
    or nullif(trim(residence.city), '') is null
    or nullif(trim(residence.barangay), '') is null
  );

notify pgrst, 'reload schema';

commit;
