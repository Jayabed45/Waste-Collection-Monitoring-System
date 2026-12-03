import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.119.2';
import { sendSmtpEmail } from './smtp-email.ts';

export type NotificationEmail = {
  id: string;
  user_id: string;
  title: string;
  message: string;
};

type AdminClient = SupabaseClient;

export async function deliverNotificationEmails(
  server: AdminClient,
  notifications: NotificationEmail[],
) {
  const results = { attempted: notifications.length, sent: 0, failed: 0 };
  for (const notice of notifications) {
    const { data, error } = await server.auth.admin.getUserById(notice.user_id);
    const email = data.user?.email?.trim();
    if (error || !email) {
      results.failed += 1;
      await server.from('notifications').update({
        email_delivery_status: 'failed',
        email_error: 'Recipient email is unavailable. Check the Edge Function logs.',
      }).in('id', [notice.id]).eq('email_delivery_status', 'sending').select('id');
      continue;
    }

    try {
      await sendSmtpEmail({ to: email, subject: notice.title, body: notice.message });
      const { error: updateError } = await server.from('notifications').update({
        email_delivery_status: 'sent',
        email_sent_at: new Date().toISOString(),
        email_error: null,
      }).in('id', [notice.id]).eq('email_delivery_status', 'sending').select('id');
      if (updateError) {
        console.error('Email sent, but notification status could not be saved:', updateError.message);
      }
      results.sent += 1;
    } catch (sendError) {
      results.failed += 1;
      const message = sendError instanceof Error ? sendError.message : 'SMTP email delivery failed.';
      await server.from('notifications').update({
        email_delivery_status: 'failed',
        email_error: 'Email delivery failed. Check the Edge Function logs.',
      }).in('id', [notice.id]).eq('email_delivery_status', 'sending').select('id');
      console.error(`Notification email failed for ${notice.id}:`, message);
    }
  }
  return results;
}

export async function claimNotificationEmails(
  server: AdminClient,
  notificationIds: string[],
) {
  if (notificationIds.length === 0) return [];
  const { data, error } = await server.from('notifications')
    .update({ email_delivery_status: 'sending', email_error: null })
    .in('id', notificationIds)
    .eq('email_delivery_status', 'queued')
    .select('id,user_id,title,message');
  if (error) throw new Error(`Could not claim notification emails: ${error.message}`);
  return (data ?? []) as NotificationEmail[];
}
