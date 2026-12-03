import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';
import { claimNotificationEmails, deliverNotificationEmails } from '../_shared/notification-email.ts';

const authOptions = { persistSession: false, autoRefreshToken: false };
const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: corsHeaders });

type Notice = { id: string; user_id: string; title: string; message: string; type: string };
type PushToken = { id: string; user_id: string; expo_push_token: string };
type PushTicket = { status: 'ok' | 'error'; details?: { error?: string }; message?: string };

Deno.serve(async request => {
  try {
    if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (request.method !== 'POST') return reply({ message: 'Use POST.' }, 405);

    const accessToken = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!accessToken || !supabaseUrl || !anonKey || !serviceRoleKey) {
      return reply({ message: 'A signed-in session and configured Supabase keys are required.' }, 401);
    }

    const caller = createClient(supabaseUrl, anonKey, {
      auth: authOptions,
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const identity = await caller.auth.getUser(accessToken);
    if (identity.error || !identity.data.user) return reply({ message: 'Invalid session.' }, 401);

    const input: unknown = await request.json().catch(() => null);
    if (!input || typeof input !== 'object') return reply({ message: 'Invalid request.' }, 400);
    const payload = input as Record<string, unknown>;
    const scheduleId = typeof payload.scheduleId === 'string' ? payload.scheduleId : '';
    const tripId = typeof payload.tripId === 'string' ? payload.tripId : '';
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (Boolean(scheduleId) === Boolean(tripId) || (scheduleId && !uuidPattern.test(scheduleId)) || (tripId && !uuidPattern.test(tripId))) {
      return reply({ message: 'Provide exactly one valid scheduleId or tripId.' }, 400);
    }

    let noticeQueryType: 'schedule' | 'trip_started';
    let noticeQueryColumn: 'schedule_id' | 'trip_id';
    let noticeTargetId: string;

    if (scheduleId) {
      const { data: admin, error: adminError } = await caller.from('admin_users')
        .select('user_id').eq('user_id', identity.data.user.id).maybeSingle();
      if (adminError) return reply({ message: 'Could not verify administrator access.' }, 503);
      if (!admin) return reply({ message: 'Active administrator access is required.' }, 403);
      noticeQueryType = 'schedule';
      noticeQueryColumn = 'schedule_id';
      noticeTargetId = scheduleId;
    } else {
      const { data: trip, error: tripError } = await caller.from('collection_trips')
        .select('id,collector_id').eq('id', tripId).maybeSingle();
      if (tripError) return reply({ message: 'Could not verify the collection trip.' }, 503);
      if (!trip || trip.collector_id !== identity.data.user.id) {
        return reply({ message: 'Only the collector assigned to this trip can send its start notice.' }, 403);
      }
      noticeQueryType = 'trip_started';
      noticeQueryColumn = 'trip_id';
      noticeTargetId = tripId;
    }

    const server = createClient(supabaseUrl, serviceRoleKey, { auth: authOptions });
    const emailQuery = server.from('notifications')
      .select('id,user_id,title,message')
      .eq('email_delivery_status', 'queued')
      .eq('type', scheduleId ? 'schedule' : 'trip_started')
      .limit(500);
    const { data: emailCandidates, error: emailQueryError } = await (scheduleId
      ? emailQuery.eq('schedule_id', scheduleId)
      : emailQuery.eq('trip_id', tripId));
    if (emailQueryError) return reply({ message: 'Could not load queued notification emails.' }, 503);
    const claimedEmails = await claimNotificationEmails(server, (emailCandidates ?? []).map(notice => notice.id));
    const emailResults = await deliverNotificationEmails(server, claimedEmails);

    const { data: pendingNotices, error: noticeError } = await server.from('notifications')
      .select('id,user_id,title,message,type')
      .eq(noticeQueryColumn, noticeTargetId)
      .eq('type', noticeQueryType)
      .eq('delivery_status', 'queued')
      .limit(500);
    if (noticeError) return reply({ message: 'Could not load queued resident notifications.' }, 503);
    const notices = (pendingNotices ?? []) as Notice[];
    if (notices.length === 0) return reply({ queued: 0, submitted: 0, withoutPushToken: 0, emailResults });

    const recipientIds = [...new Set(notices.map(notice => notice.user_id))];
    const { data: registeredTokens, error: tokenError } = await server.from('push_tokens')
      .select('id,user_id,expo_push_token')
      .eq('is_active', true)
      .in('user_id', recipientIds);
    if (tokenError) return reply({ message: 'Could not load resident push registrations.' }, 503);
    const tokens = (registeredTokens ?? []) as PushToken[];
    if (tokens.length === 0) {
      return reply({ queued: notices.length, submitted: 0, withoutPushToken: notices.length, emailResults });
    }

    const noticeByUser = new Map(notices.map(notice => [notice.user_id, notice]));
    const targetedTokens = tokens.filter(token => noticeByUser.has(token.user_id));
    const targetNoticeIds = [...new Set(targetedTokens.map(token => noticeByUser.get(token.user_id)!.id))];
    const { data: claimedNotices, error: claimError } = await server.from('notifications')
      .update({ delivery_status: 'submitted', sent_at: new Date().toISOString() })
      .in('id', targetNoticeIds)
      .eq('delivery_status', 'queued')
      .select('id,user_id,title,message,type');
    if (claimError) return reply({ message: 'Could not claim resident notifications for push delivery.' }, 503);

    const claimed = (claimedNotices ?? []) as Notice[];
    if (claimed.length === 0) return reply({ queued: notices.length, submitted: 0, withoutPushToken: 0 });
    const claimedByUser = new Map(claimed.map(notice => [notice.user_id, notice]));
    const deliverableTokens = targetedTokens.filter(token => claimedByUser.has(token.user_id));
    const submittedIds = new Set<string>();
    const retryIds = new Set<string>();
    const failedIds = new Set<string>();
    const invalidTokenIds = new Set<string>();
    const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

    for (let offset = 0; offset < deliverableTokens.length; offset += 100) {
      const batch = deliverableTokens.slice(offset, offset + 100);
      const batchNoticeIds = new Set<string>();
      const messages = batch.map(token => {
        const notice = claimedByUser.get(token.user_id)!;
        batchNoticeIds.add(notice.id);
        return {
          to: token.expo_push_token,
          title: notice.title,
          body: notice.message,
          sound: 'default',
          channelId: 'collection-updates',
          priority: 'high',
          data: { notificationId: notice.id, type: notice.type, screen: '/resident/home' },
        };
      });

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
        if (expoAccessToken) headers.Authorization = `Bearer ${expoAccessToken}`;
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST', headers, body: JSON.stringify(messages),
        });
        if (!response.ok) {
          for (const id of batchNoticeIds) retryIds.add(id);
          console.error('Expo push endpoint returned HTTP', response.status);
          continue;
        }

        const result = await response.json() as { data?: PushTicket[] };
        (result.data ?? []).forEach((ticket, index) => {
          const token = batch[index];
          const notice = claimedByUser.get(token.user_id)!;
          if (ticket.status === 'ok') submittedIds.add(notice.id);
          else {
            failedIds.add(notice.id);
            if (ticket.details?.error === 'DeviceNotRegistered') invalidTokenIds.add(token.id);
          }
        });
        if (!result.data) for (const id of batchNoticeIds) retryIds.add(id);
      } catch (error) {
        console.error('Resident push request failed:', error);
        for (const id of batchNoticeIds) retryIds.add(id);
      }
    }

    if (invalidTokenIds.size > 0) {
      await server.from('push_tokens').update({ is_active: false }).in('id', [...invalidTokenIds]);
    }

    const retry = [...retryIds].filter(id => !submittedIds.has(id));
    if (retry.length > 0) {
      const { error } = await server.from('notifications').update({ delivery_status: 'queued', sent_at: null }).in('id', retry);
      if (error) return reply({ message: 'Push delivery failed and queued notifications could not be restored for retry.' }, 503);
    }

    const failed = [...failedIds].filter(id => !submittedIds.has(id) && !retryIds.has(id));
    if (failed.length > 0) {
      const { error } = await server.from('notifications').update({ delivery_status: 'failed' }).in('id', failed);
      if (error) return reply({ message: 'Some push notifications failed and their delivery status could not be saved.' }, 503);
    }

    return reply({
      queued: notices.length,
      submitted: submittedIds.size,
      failed: failed.length,
      withoutPushToken: notices.length - targetNoticeIds.length,
      emailResults,
    });
  } catch (error) {
    console.error('deliver-resident-notifications failed:', error);
    return reply({ message: 'Could not deliver resident push notifications. Check the Edge Function logs.' }, 500);
  }
});
