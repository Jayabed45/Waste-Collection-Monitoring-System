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

-- Ensure deleting a residence doesn't fail if collection_logs reference it.
alter table public.collection_logs
  drop constraint if exists collection_logs_residence_id_fkey,
  add constraint collection_logs_residence_id_fkey
    foreign key (residence_id) references public.residences(id) on delete cascade;
