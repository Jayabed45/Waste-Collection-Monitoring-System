-- GPS sample timestamps must use the database clock, not the collector device clock.
begin;

alter table public.truck_locations
  alter column updated_at set default clock_timestamp();

create or replace function app_private.validate_location()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  trip public.collection_trips%rowtype;
  database_time timestamptz;
begin
  select * into trip
  from public.collection_trips
  where id = new.trip_id and truck_id = new.truck_id and status = 'active'
  for share;

  if not found then
    raise exception 'Location requires an active trip for this truck' using errcode = '23514';
  end if;

  database_time := clock_timestamp();
  if tg_op = 'UPDATE' then
    new.updated_at := greatest(database_time, trip.started_at + interval '1 microsecond', old.updated_at + interval '1 microsecond');
  else
    new.updated_at := greatest(database_time, trip.started_at + interval '1 microsecond');
  end if;

  return new;
end $$;

commit;
