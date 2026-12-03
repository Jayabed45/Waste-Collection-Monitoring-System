-- Allow the server-only manage-users Edge Function to activate collector
-- profiles and insert their account-created notifications.
begin;

grant select, insert, update, delete on public.profiles, public.notifications to service_role;

commit;
