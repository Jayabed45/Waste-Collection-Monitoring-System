-- Keep completed/cancelled schedules for reports and collection history while
-- allowing a new schedule for the same route, date, and start time.
alter table public.schedules
  drop constraint if exists schedules_route_id_collection_date_start_time_key;

create unique index if not exists schedules_one_scheduled_slot
  on public.schedules(route_id, collection_date, start_time)
  where status = 'scheduled';
