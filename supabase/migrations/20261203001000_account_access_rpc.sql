-- Install the administrator-only account approval RPC for existing projects.
-- Without this function, the Residents approval buttons can be tapped but
-- Supabase cannot apply the selected role and active status.
begin;

create or replace function public.set_account_access(
  target_id uuid,
  requested_role public.user_role,
  requested_status public.account_status
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or target_id = actor then
    raise exception 'An active administrator must manage another account' using errcode = '42501';
  end if;

  perform id
  from public.profiles
  where id in (actor, target_id)
  order by id
  for update;

  if not exists (
    select from public.profiles
    where id = actor and role = 'admin' and status = 'active'
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;

  update public.profiles
  set role = requested_role, status = requested_status
  where id = target_id;

  if not found then
    raise exception 'Unknown profile' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_account_access(uuid, public.user_role, public.account_status)
  from public, anon, authenticated;
grant execute on function public.set_account_access(uuid, public.user_role, public.account_status)
  to authenticated;

commit;
