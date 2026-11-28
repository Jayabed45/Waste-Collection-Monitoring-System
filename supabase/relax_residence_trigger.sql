-- Migration: relax the residence validation trigger.
--
-- The original trigger blocked any insert/update unless:
--   1. resident_id belongs to a 'resident' profile  (keep this check)
--   2. coordinates fall inside an active service-area polygon  (REMOVE this check)
--
-- After this change a resident can register their pickup point anywhere on the map.
-- The area_id column is also made optional (run make_area_id_optional.sql first,
-- or combine both alters here).

-- Step 1: make area_id nullable (idempotent – safe to run even if already done)
alter table public.residences
  alter column area_id drop not null;

-- Step 2: replace the trigger function – keep only the resident-role check.
create or replace function app_private.validate_residence()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not exists (
    select from public.profiles
    where id = new.resident_id and role = 'resident'
  ) then
    raise exception 'Residence requires a valid resident account'
      using errcode = '23514';
  end if;
  return new;
end $$;
