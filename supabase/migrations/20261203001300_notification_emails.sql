-- Track email delivery separately from push delivery for every in-app notice.
-- Existing notices are marked as already handled so migration will not email old records.
begin;

alter table public.notifications
  add column if not exists email_delivery_status text not null default 'sent'
    check (email_delivery_status in ('queued', 'sending', 'sent', 'failed')),
  add column if not exists email_sent_at timestamptz,
  add column if not exists email_error text;

alter table public.notifications alter column email_delivery_status set default 'queued';
grant update(email_delivery_status, email_sent_at, email_error) on public.notifications to service_role;

commit;
