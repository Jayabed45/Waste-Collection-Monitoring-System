-- Run in a development project's SQL Editor after schema.sql.
-- Copy the generated password from the first result. Reruns do not reset it.
create extension if not exists pgcrypto with schema extensions;

create or replace function pg_temp.seed_waste_admin()
returns table (login_email text, generated_password text, result text)
language plpgsql security invoker set search_path = '' as $$
declare
  seed_email constant text := 'admin@waste.test';
  account_id uuid;
  password_once text;
begin
  perform pg_advisory_xact_lock(hashtextextended('waste.dev.seed.admin', 0));
  select u.id into account_id from auth.users u where lower(u.email) = seed_email;
  if found then
    return query select seed_email, null::text,
      'Account already exists. Run reset_dev_admin_password.sql to recover access.'::text;
    return;
  end if;

  account_id := gen_random_uuid();
  password_once := encode(extensions.gen_random_bytes(24), 'hex') || 'aA1!';
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', account_id, 'authenticated', 'authenticated',
    seed_email, extensions.crypt(password_once, extensions.gen_salt('bf', 10)), now(),
    '', '', '', '', '{"provider":"email","providers":["email"],"seed":"waste-dev-admin"}',
    '{"full_name":"Development Admin"}', now(), now()
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), account_id, account_id::text, 'email',
    jsonb_build_object('sub', account_id::text, 'email', seed_email, 'email_verified', true), now(), now());

  -- The existing Auth signup trigger creates the matching profile.
  update public.profiles set role = 'admin', status = 'active' where id = account_id;
  if not found then raise exception 'Missing signup trigger. Apply schema.sql first.'; end if;
  return query select seed_email, password_once, 'Created'::text;
end;
$$;

select * from pg_temp.seed_waste_admin();
