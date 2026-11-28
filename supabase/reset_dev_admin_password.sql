-- Run the whole file once in the development project's SQL Editor.
create extension if not exists pgcrypto with schema extensions;

create or replace function pg_temp.reset_waste_dev_password()
returns table(login_email text, generated_password text, result text)
language plpgsql security invoker set search_path = '' as $$
declare
  target_email constant text := 'admin@waste.test';
  target_id uuid;
  profile_role public.user_role;
  profile_status public.account_status;
  new_password text;
begin
  perform pg_advisory_xact_lock(hashtextextended('waste.dev.seed.admin', 0));
  select u.id into strict target_id from auth.users u
    where lower(u.email) = target_email for update;

  select p.role, p.status into profile_role, profile_status from public.profiles p
    where p.id = target_id for share;
  if not found then
    return query select target_email, null::text, 'Missing profile. Check the signup trigger and this user in public.profiles.';
    return;
  end if;
  if profile_role <> 'admin' or profile_status <> 'active' then
    return query select target_email, null::text,
      format('Password unchanged. Profile role: %s; status: %s. An active administrator must review account access.', profile_role, profile_status);
    return;
  end if;

  new_password := encode(extensions.gen_random_bytes(24), 'hex') || 'aA1!';
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)),
    updated_at = now() where id = target_id;
  return query select target_email, new_password, 'Password reset'::text;
exception
  when no_data_found then
    return query select target_email, null::text, 'Account missing. Run seed.sql in this development project.';
  when too_many_rows then
    return query select target_email, null::text, 'Multiple matching users. Review their IDs in Authentication first.';
end;
$$;

select * from pg_temp.reset_waste_dev_password();
