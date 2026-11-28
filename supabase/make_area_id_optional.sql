-- Migration: make area_id optional on residences
-- Residents can now save their pickup pin without needing an admin-activated service area.
-- area_id is kept as a nullable FK so existing rows and admin queries still work.

alter table public.residences
  alter column area_id drop not null;
