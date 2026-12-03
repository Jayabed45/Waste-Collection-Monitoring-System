-- Let residents remove their own current pickup location while retaining
-- submitted collection outcomes and their address snapshots.
begin;

grant delete on public.residences to authenticated;
drop policy if exists residence_delete on public.residences;
create policy residence_delete on public.residences
  for delete to authenticated
  using (
    resident_id = (select auth.uid())
    and (select app_private.active_role()) = 'resident'
  );

alter table public.collection_logs
  alter column residence_id drop not null,
  add column if not exists residence_address text;

update public.collection_logs as log
set residence_address = residence.address
from public.residences as residence
where log.residence_id = residence.id
  and log.residence_address is null;

grant insert(residence_address), update(residence_address)
  on public.collection_logs to authenticated;

alter table public.collection_logs
  drop constraint if exists collection_logs_residence_id_fkey,
  add constraint collection_logs_residence_id_fkey
    foreign key (residence_id) references public.residences(id) on delete set null;

notify pgrst, 'reload schema';
commit;
