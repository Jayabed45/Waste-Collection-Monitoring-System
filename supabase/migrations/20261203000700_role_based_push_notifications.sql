-- Enable remote push registration and operational notices for every active role.
begin;

alter table public.notifications
  add column if not exists assignment_id uuid references public.assignments(id) on delete set null;

create unique index if not exists one_assignment_notice
  on public.notifications(user_id, assignment_id)
  where type = 'assignment' and assignment_id is not null;
create unique index if not exists one_admin_trip_started_notice
  on public.notifications(user_id, trip_id)
  where type = 'admin_trip_started' and trip_id is not null;
create unique index if not exists one_admin_trip_completed_notice
  on public.notifications(user_id, trip_id)
  where type = 'admin_trip_completed' and trip_id is not null;

drop policy if exists token_register on public.push_tokens;
create policy token_register on public.push_tokens for insert to authenticated
  with check (user_id = (select auth.uid()) and (select app_private.active_role()) is not null);
drop policy if exists token_update on public.push_tokens;
create policy token_update on public.push_tokens for update to authenticated
  using (user_id = (select auth.uid()) and (select app_private.active_role()) is not null)
  with check (user_id = (select auth.uid()) and (select app_private.active_role()) is not null);

create or replace function public.register_push_token(token_value text, platform_value text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or app_private.active_role() is null then
    raise exception 'An active signed-in account is required to register push notifications.';
  end if;
  if token_value is null or trim(token_value) = '' then raise exception 'A push token is required.'; end if;
  if platform_value not in ('ios', 'android') then raise exception 'Unsupported push platform.'; end if;

  insert into public.push_tokens(user_id, expo_push_token, platform, is_active)
  values (auth.uid(), trim(token_value), platform_value, true)
  on conflict (expo_push_token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        is_active = true;
end $$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create or replace function app_private.queue_collector_assignment_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  collector_name text;
  route_name text;
  truck_name text;
  scheduled_date date;
  start_at time;
  end_at time;
begin
  select coalesce(nullif(trim(p.full_name), ''), 'Collector'),
         coalesce(nullif(trim(rt.route_name), ''), ar.name),
         tr.truck_number, s.collection_date, s.start_time, s.end_time
    into collector_name, route_name, truck_name, scheduled_date, start_at, end_at
    from public.schedules s
    join public.routes rt on rt.id = s.route_id
    join public.areas ar on ar.id = rt.area_id
    join public.trucks tr on tr.id = new.truck_id
    join public.profiles p on p.id = new.collector_id
   where s.id = new.schedule_id;

  if route_name is null then return new; end if;

  insert into public.notifications(user_id, assignment_id, title, message, type)
  values (
    new.collector_id,
    new.id,
    'New collection assignment',
    format('Hello %s, you were assigned to %s on %s from %s to %s with truck %s.',
      collector_name,
      route_name,
      to_char(scheduled_date, 'FMDay, FMMonth DD, YYYY'),
      to_char(start_at, 'FMHH12:MI AM'),
      to_char(end_at, 'FMHH12:MI AM'),
      coalesce(truck_name, 'your assigned truck')),
    'assignment'
  )
  on conflict (user_id, assignment_id) where type = 'assignment' and assignment_id is not null do nothing;
  return new;
end $$;
revoke all on function app_private.queue_collector_assignment_notice() from public, anon, authenticated;
drop trigger if exists queue_collector_assignment_notice on public.assignments;
create trigger queue_collector_assignment_notice
  after insert or update of collector_id, truck_id, schedule_id on public.assignments
  for each row execute function app_private.queue_collector_assignment_notice();

create or replace function app_private.queue_admin_trip_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  notice_type text;
  notice_title text;
  collector_name text;
  route_name text;
  truck_name text;
begin
  if tg_op = 'INSERT' and new.status = 'active' then
    notice_type := 'admin_trip_started';
    notice_title := 'Collection trip started';
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status and new.status = 'completed' then
    notice_type := 'admin_trip_completed';
    notice_title := 'Collection trip completed';
  else
    return new;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), 'Collector'),
         coalesce(nullif(trim(rt.route_name), ''), ar.name), tr.truck_number
    into collector_name, route_name, truck_name
    from public.assignments a
    join public.schedules s on s.id = a.schedule_id
    join public.routes rt on rt.id = s.route_id
    join public.areas ar on ar.id = rt.area_id
    join public.trucks tr on tr.id = new.truck_id
    join public.profiles p on p.id = new.collector_id
   where a.id = new.assignment_id;

  if route_name is null then return new; end if;

  if notice_type = 'admin_trip_started' then
    insert into public.notifications(user_id, trip_id, title, message, type)
    select p.id, new.id, notice_title,
      format('%s started %s on %s using truck %s.', collector_name, route_name,
        to_char((select collection_date from public.schedules s join public.assignments a on a.schedule_id = s.id where a.id = new.assignment_id), 'FMDay, FMMonth DD, YYYY'),
        coalesce(truck_name, 'a truck')),
      notice_type
    from public.profiles p where p.role = 'admin' and p.status = 'active'
    on conflict (user_id, trip_id) where type = 'admin_trip_started' and trip_id is not null do nothing;
  else
    insert into public.notifications(user_id, trip_id, title, message, type)
    select p.id, new.id, notice_title,
      format('%s completed %s using truck %s.', collector_name, route_name, coalesce(truck_name, 'a truck')),
      notice_type
    from public.profiles p where p.role = 'admin' and p.status = 'active'
    on conflict (user_id, trip_id) where type = 'admin_trip_completed' and trip_id is not null do nothing;
  end if;

  return new;
end $$;
revoke all on function app_private.queue_admin_trip_notice() from public, anon, authenticated;
drop trigger if exists queue_admin_trip_notice on public.collection_trips;
create trigger queue_admin_trip_notice
  after insert or update of status on public.collection_trips
  for each row execute function app_private.queue_admin_trip_notice();

create or replace function app_private.queue_admin_missed_stop_notice()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  collector_name text;
  location_name text;
begin
  if new.status not in ('missed', 'skipped') then return new; end if;
  if tg_op = 'UPDATE' and old.status = new.status then return new; end if;

  select coalesce(nullif(trim(p.full_name), ''), 'Collector'),
         coalesce(nullif(trim(new.residence_address), ''), 'a pickup location')
    into collector_name, location_name
    from public.collection_trips t
    join public.profiles p on p.id = t.collector_id
   where t.id = new.trip_id;
  if collector_name is null then return new; end if;

  insert into public.notifications(user_id, trip_id, title, message, type)
  select p.id, new.trip_id, initcap(new.status::text) || ' pickup stop',
    format('%s recorded a %s pickup at %s.', collector_name, new.status::text, location_name),
    'admin_stop_outcome'
  from public.profiles p where p.role = 'admin' and p.status = 'active';
  return new;
end $$;
revoke all on function app_private.queue_admin_missed_stop_notice() from public, anon, authenticated;
drop trigger if exists queue_admin_missed_stop_notice on public.collection_logs;
create trigger queue_admin_missed_stop_notice
  after insert or update of status on public.collection_logs
  for each row execute function app_private.queue_admin_missed_stop_notice();

grant select, update on public.notifications, public.push_tokens to service_role;
notify pgrst, 'reload schema';
commit;
