-- Let residents save a valid pickup pin even when a service-area polygon
-- has not been surveyed yet or does not accurately cover the selected address.
begin;

alter table public.residences
  alter column area_id drop not null;

alter table public.areas
  alter column boundary drop not null;

create or replace function app_private.validate_residence()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select from public.profiles
    where id = new.resident_id and role = 'resident'
  ) then
    raise exception 'Residence requires a valid resident account'
      using errcode = '23514';
  end if;

  -- Latitude and longitude ranges are enforced by the table constraints.
  -- Area assignment and polygon coverage are not prerequisites for saving.
  return new;
end
$$;

notify pgrst, 'reload schema';
commit;
