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

    const { data: profile, error: profileError } = await caller.from('profiles')
      .select('role,status').eq('id', identity.data.user.id).maybeSingle();
    if (profileError) return reply({ message: 'Could not verify the account role.' }, 503);
    if (!profile || profile.status !== 'active') return reply({ message: 'An active account is required.' }, 403);

    const input: unknown = await request.json().catch(() => ({}));
    if (!input || typeof input !== 'object' || Array.isArray(input)) return reply({ message: 'Invalid request.' }, 400);
    const payload = input as Record<string, unknown>;
    const assignmentId = typeof payload.assignmentId === 'string' ? payload.assignmentId : '';
    const tripId = typeof payload.tripId === 'string' ? payload.tripId : '';
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if ((assignmentId && tripId) ||
      (assignmentId && !uuidPattern.test(assignmentId)) || (tripId && !uuidPattern.test(tripId))) {
      return reply({ message: 'Provide one valid assignmentId or tripId, or an empty body to send your queued notices.' }, 400);
    }

    const server = createClient(supabaseUrl, serviceRoleKey, { auth: authOptions });
    let query = server.from('notifications').select('id,user_id,title,message,type')
      .eq('delivery_status', 'queued');

    if (assignmentId) {
      if (profile.role !== 'admin') return reply({ message: 'Only an administrator can dispatch assignment notices.' }, 403);
      const { data: admin, error: adminError } = await caller.from('admin_users')
        .select('user_id').eq('user_id', identity.data.user.id).maybeSingle();
      if (adminError) return reply({ message: 'Could not verify administrator access.' }, 503);
      if (!admin) return reply({ message: 'Active administrator access is required.' }, 403);
      const { data: assignment, error: assignmentError } = await caller.from('assignments')
        .select('id').eq('id', assignmentId).maybeSingle();
      if (assignmentError) return reply({ message: 'Could not verify the assignment.' }, 503);
      if (!assignment) return reply({ message: 'Assignment not found.' }, 404);
      query = query.eq('assignment_id', assignmentId).eq('type', 'assignment');
    } else if (tripId) {
      const { data: trip, error: tripError } = await caller.from('collection_trips')
        .select('id,collector_id,status').eq('id', tripId).maybeSingle();
      if (tripError) return reply({ message: 'Could not verify the collection trip.' }, 503);
      if (!trip || trip.collector_id !== identity.data.user.id || !['active', 'paused', 'completed'].includes(trip.status)) {
        return reply({ message: 'Only the collector assigned to this active or completed trip can dispatch its admin notices.' }, 403);
      }
      query = query.eq('trip_id', tripId).in('type', [
        'admin_trip_started', 'admin_trip_completed', 'admin_stop_outcome',
      ]);
    } else {
      query = query.eq('user_id', identity.data.user.id);
    }

    const emailQuery = server.from('notifications')
      .select('id,user_id,title,message')
      .eq('email_delivery_status', 'queued')
      .limit(500);
    const emailQueryResult = assignmentId
      ? await emailQuery.eq('assignment_id', assignmentId).eq('type', 'assignment')
      : tripId
      ? await emailQuery.eq('trip_id', tripId).in('type', [
        'admin_trip_started', 'admin_trip_completed', 'admin_stop_outcome',
      ])
      : await emailQuery.eq('user_id', identity.data.user.id);
    const { data: emailCandidates, error: emailQueryError } = emailQueryResult;
    if (emailQueryError) return reply({ message: 'Could not load queued notification emails.' }, 503);
    const claimedEmails = await claimNotificationEmails(server, (emailCandidates ?? []).map(notice => notice.id));
    const emailResults = await deliverNotificationEmails(server, claimedEmails);

    const { data: pending, error: pendingError } = await query.limit(500);
    if (pendingError) return reply({ message: 'Could not load queued notifications.' }, 503);
    const notices = (pending ?? []) as Notice[];
    if (notices.length === 0) return reply({ queued: 0, submitted: 0, failed: 0, withoutPushToken: 0, emailResults });

    const userIds = [...new Set(notices.map(notice => notice.user_id))];
    const { data: registeredTokens, error: tokenError } = await server.from('push_tokens')
      .select('id,user_id,expo_push_token').eq('is_active', true).in('user_id', userIds);
    if (tokenError) return reply({ message: 'Could not load push registrations.' }, 503);
    const tokens = (registeredTokens ?? []) as PushToken[];
    if (tokens.length === 0) {
      return reply({ queued: notices.length, submitted: 0, failed: 0, withoutPushToken: notices.length, emailResults });
    }

    const noticesByUser = new Map<string, Notice[]>();
    for (const notice of notices) {
      const recipientNotices = noticesByUser.get(notice.user_id) ?? [];
      recipientNotices.push(notice);
      noticesByUser.set(notice.user_id, recipientNotices);
    }
    const messages = tokens.flatMap(token => (noticesByUser.get(token.user_id) ?? []).map(notice => ({
      token,
      notice,
      body: notice.type === 'account'
        ? 'Your collector account is ready. Open the app to view your sign-in details.'
        : notice.message,
    })));
    const noticeIds = [...new Set(messages.map(item => item.notice.id))];
    const { data: claimedRows, error: claimError } = await server.from('notifications')
      .update({ delivery_status: 'submitted', sent_at: new Date().toISOString() })
      .in('id', noticeIds).eq('delivery_status', 'queued').select('id');
    if (claimError) return reply({ message: 'Could not claim notifications for push delivery.' }, 503);
    const claimedIds = new Set((claimedRows ?? []).map(row => row.id));
    const deliverable = messages.filter(item => claimedIds.has(item.notice.id));
    const submitted = new Set<string>();
    const failed = new Set<string>();
    const retry = new Set<string>();
    const invalidTokenIds = new Set<string>();
    const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');

    for (let offset = 0; offset < deliverable.length; offset += 100) {
      const batch = deliverable.slice(offset, offset + 100);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
        if (expoAccessToken) headers.Authorization = `Bearer ${expoAccessToken}`;
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers,
          body: JSON.stringify(batch.map(({ token, notice, body }) => ({
            to: token.expo_push_token,
            title: notice.title,
            body,
            sound: 'default',
            channelId: 'collection-updates',
            priority: 'high',
            data: { notificationId: notice.id, type: notice.type },
          }))),
        });
        if (!response.ok) {
          for (const item of batch) retry.add(item.notice.id);
          continue;
        }
        const result = await response.json() as { data?: PushTicket[] };
        if (!result.data) {
          for (const item of batch) retry.add(item.notice.id);
          continue;
        }
        result.data.forEach((ticket, index) => {
          const item = batch[index];
          if (!item) return;
          if (ticket.status === 'ok') submitted.add(item.notice.id);
          else {
            if (ticket.details?.error === 'DeviceNotRegistered') {
              invalidTokenIds.add(item.token.id);
              retry.add(item.notice.id);
            } else {
              failed.add(item.notice.id);
            }
          }
        });
        for (const item of batch.slice(result.data.length)) retry.add(item.notice.id);
      } catch (error) {
        console.error('Push request failed:', error);
        for (const item of batch) retry.add(item.notice.id);
      }
    }

    if (invalidTokenIds.size) {
      await server.from('push_tokens').update({ is_active: false }).in('id', [...invalidTokenIds]);
    }
    const retryIds = [...retry].filter(id => !submitted.has(id));
    if (retryIds.length) {
      const { error } = await server.from('notifications').update({ delivery_status: 'queued', sent_at: null }).in('id', retryIds);
      if (error) return reply({ message: 'Push failed and queued notifications could not be restored.' }, 503);
    }
    const failedIds = [...failed].filter(id => !submitted.has(id) && !retry.has(id));
    if (failedIds.length) {
      const { error } = await server.from('notifications').update({ delivery_status: 'failed' }).in('id', failedIds);
      if (error) return reply({ message: 'Push failures could not be recorded.' }, 503);
    }

    return reply({
      queued: notices.length,
      submitted: submitted.size,
      failed: failedIds.length,
      withoutPushToken: notices.length - noticeIds.length,
      emailResults,
    });
  } catch (error) {
    console.error('deliver-user-notifications failed:', error);
    return reply({ message: 'Could not deliver push notifications. Check the Edge Function logs.' }, 500);
  }
});
