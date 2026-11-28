-- Supabase SQL Editor on an isolated development database, after phase2_auth.sql.
begin;
insert into auth.users(id,raw_user_meta_data,email_confirmed_at) values
 ('20000000-0000-4000-a000-000000000001','{"role":"admin","status":"active"}',now()),
 ('20000000-0000-4000-a000-000000000002','{}',now()),
 ('20000000-0000-4000-a000-000000000003','{}',now());
update public.profiles set role='admin',status='active' where id='20000000-0000-4000-a000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select public.set_account_access('20000000-0000-4000-a000-000000000002','resident','active');
select public.set_account_access('20000000-0000-4000-a000-000000000003','collector','active');
do $$ begin
  begin perform public.set_account_access(auth.uid(),'admin','active'); raise exception 'Self management allowed';
  exception when insufficient_privilege then null; end;
end $$;
do $$ declare uid uuid; begin
  foreach uid in array array['20000000-0000-4000-a000-000000000002'::uuid,'20000000-0000-4000-a000-000000000003'::uuid] loop
    perform set_config('request.jwt.claim.sub',uid::text,true);
    if exists(select from public.admin_users) or exists(select from public.dashboard_totals()) then raise exception 'Admin data leak'; end if;
    begin perform public.set_account_access('20000000-0000-4000-a000-000000000001','resident','inactive'); raise exception 'Non-admin management allowed';
    exception when insufficient_privilege then null; end;
    begin update public.profiles set role='admin',status='active' where id=uid; raise exception 'Direct escalation allowed';
    exception when insufficient_privilege then null; end;
    if (select count(*) from public.profiles)<>1 then raise exception 'Profile isolation failed'; end if;
  end loop;
end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select public.set_account_access('20000000-0000-4000-a000-000000000003','admin','active');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000003',true);
do $$ begin if not exists(select from public.admin_users) then raise exception 'Admin provisioning failed'; end if; end $$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select public.set_account_access('20000000-0000-4000-a000-000000000003','admin','suspended');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000003',true);
do $$ begin
  begin perform public.set_account_access('20000000-0000-4000-a000-000000000002','admin','active'); raise exception 'Suspended grant allowed';
  exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$ begin
  begin perform public.set_account_access('20000000-0000-4000-a000-000000000002','admin','active'); raise exception 'Anonymous grant allowed';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
