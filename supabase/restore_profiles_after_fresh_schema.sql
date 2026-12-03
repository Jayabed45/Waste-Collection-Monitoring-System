-- Run after schema.sql has recreated public.profiles and its enum types.
-- Restores retained Supabase Auth accounts and their existing app roles/status.
begin;

do $$
begin
  if to_regclass('public._reset_profiles_backup') is null then
    raise exception 'Profile backup is missing. Run drop_app_schema_keep_accounts.sql first.';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles is missing. Run schema.sql before restoring accounts.';
  end if;
end $$;

insert into public.profiles (
  id, full_name, phone_number, avatar_url, role, status, created_at, updated_at
)
select
  backup.id,
  backup.full_name,
  backup.phone_number,
  backup.avatar_url,
  backup.role::public.user_role,
  backup.status::public.account_status,
  backup.created_at,
  backup.updated_at
from public._reset_profiles_backup as backup
join auth.users as account on account.id = backup.id
on conflict (id) do update set
  full_name = excluded.full_name,
  phone_number = excluded.phone_number,
  avatar_url = excluded.avatar_url,
  role = excluded.role,
  status = excluded.status,
  created_at = excluded.created_at,
  updated_at = excluded.updated_at;

drop table public._reset_profiles_backup;

commit;
