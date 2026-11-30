-- Keep the legacy column populated for database compatibility while removing
-- waste type from schedule creation and display workflows.
alter table public.schedules
  alter column waste_type set default 'Unspecified';
