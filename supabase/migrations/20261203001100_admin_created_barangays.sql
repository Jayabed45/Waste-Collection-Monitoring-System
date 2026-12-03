-- Allow admins to create a service area with a representative map pin and attribution.
begin;

alter table public.areas
  add column if not exists center_latitude double precision
    check (center_latitude is null or center_latitude between -90 and 90),
  add column if not exists center_longitude double precision
    check (center_longitude is null or center_longitude between -180 and 180),
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

grant insert(center_latitude, center_longitude, created_by) on public.areas to authenticated;
notify pgrst, 'reload schema';

commit;
