-- Migration: allow residents to delete their own registered residence.
--
-- schema.sql only granted SELECT, INSERT, and UPDATE on public.residences
-- to authenticated users, and had no DELETE RLS policy.

grant delete on public.residences to authenticated;

drop policy if exists residence_delete on public.residences;
create policy residence_delete on public.residences
  for delete to authenticated
  using (
    resident_id = (select auth.uid())
    and (select app_private.active_role()) = 'resident'
  );

-- Keep collection history when a resident removes their current location.
alter table public.collection_logs
  alter column residence_id drop not null;

alter table public.collection_logs
  add column if not exists residence_address text;

update public.collection_logs l
set residence_address = r.address
from public.residences r
where l.residence_id = r.id and l.residence_address is null;

grant insert(residence_address), update(residence_address)
  on public.collection_logs to authenticated;

alter table public.collection_logs
  drop constraint if exists collection_logs_residence_id_fkey,
  add constraint collection_logs_residence_id_fkey
    foreign key (residence_id) references public.residences(id) on delete set null;
