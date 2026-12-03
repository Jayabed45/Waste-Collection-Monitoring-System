-- Record which administrator explicitly created a collection route.
begin;

alter table public.routes
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

grant insert(created_by) on public.routes to authenticated;

notify pgrst, 'reload schema';
commit;
