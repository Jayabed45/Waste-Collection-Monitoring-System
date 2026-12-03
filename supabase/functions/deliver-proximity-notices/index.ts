import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { claimNotificationEmails, deliverNotificationEmails } from '../_shared/notification-email.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: Record<string, unknown>, status = 200) =>
  Response.json(body, { status, headers: cors });
const authOptions = { persistSession: false, autoRefreshToken: false };

type QueuedNotice = { id: string; user_id: string; title: string; message: string };
type PushToken = { id: string; user_id: string; expo_push_token: string };
type PushTicket = {
  status: 'ok' | 'error';
  details?: { error?: string };
  message?: string;
};

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return reply({ message: 'Use POST.' }, 405);

  const authorization = request.headers.get('Authorization');
  const accessToken = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!accessToken || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return reply({ message: 'A signed-in session is required.' }, 401);
  }

  const caller = createClient(supabaseUrl, anonKey, {
    auth: authOptions,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const identity = await caller.auth.getUser(accessToken);
  if (identity.error || !identity.data.user) return reply({ message: 'Invalid session.' }, 401);

  const input: unknown = await request.json().catch(() => null);
  const tripId = input && typeof input === 'object' && 'tripId' in input && typeof input.tripId === 'string'
    ? input.tripId
    : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tripId)) {
    return reply({ message: 'A valid trip ID is required.' }, 400);
  }

  const server = createClient(supabaseUrl, serviceRoleKey, { auth: authOptions });
  const { data: trip, error: tripError } = await server
    .from('collection_trips')
    .select('id,collector_id,status')
    .eq('id', tripId)
    .maybeSingle();
  if (tripError) return reply({ message: 'Could not verify collection trip.' }, 503);
  if (!trip || trip.collector_id !== identity.data.user.id || trip.status !== 'active') {
    return reply({ message: 'Only the collector with the active trip can request notice delivery.' }, 403);
  }

  const { data: emailCandidates, error: emailQueryError } = await server.from('notifications')
    .select('id,user_id,title,message')
    .eq('trip_id', tripId)
    .eq('type', 'proximity')
    .eq('email_delivery_status', 'queued')
    .limit(500);
  if (emailQueryError) return reply({ message: 'Could not load queued notification emails.' }, 503);
  const claimedEmails = await claimNotificationEmails(server, (emailCandidates ?? []).map(notice => notice.id));
  const emailResults = await deliverNotificationEmails(server, claimedEmails);

  const { data: notices, error: noticesError } = await server
    .from('notifications')
    .select('id,user_id,title,message')
    .eq('trip_id', tripId)
    .eq('type', 'proximity')
    .eq('delivery_status', 'queued')
    .limit(100);
  if (noticesError) return reply({ message: 'Could not load queued resident notices.' }, 503);
  const queued = (notices ?? []) as QueuedNotice[];
  if (queued.length === 0) return reply({ queued: 0, sent: 0, emailResults });

  const userIds = [...new Set(queued.map(notice => notice.user_id))];
  const { data: tokens, error: tokensError } = await server
    .from('push_tokens')
    .select('id,user_id,expo_push_token')
    .eq('is_active', true)
    .in('user_id', userIds);
  if (tokensError) return reply({ message: 'Could not load resident push registrations.' }, 503);
  const activeTokens = (tokens ?? []) as PushToken[];
  if (activeTokens.length === 0) return reply({ queued: queued.length, sent: 0, emailResults });

  const noticesByUser = new Map(queued.map(notice => [notice.user_id, notice]));
  const sentUsers = new Set<string>();
  const invalidTokenIds: string[] = [];
  const accessTokenForExpo = Deno.env.get('EXPO_ACCESS_TOKEN');

  for (let offset = 0; offset < activeTokens.length; offset += 100) {
    const batch = activeTokens.slice(offset, offset + 100);
    const payload = batch.map(token => {
      const notice = noticesByUser.get(token.user_id)!;
      return {
        to: token.expo_push_token,
        title: notice.title,
        body: notice.message,
        sound: 'default',
        channelId: 'collection-updates',
        priority: 'high',
        ttl: 120,
        data: { notificationId: notice.id, screen: '/resident/track' },
      };
    });

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (accessTokenForExpo) headers.Authorization = `Bearer ${accessTokenForExpo}`;
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!response.ok) continue;
      const result = await response.json() as { data?: PushTicket[] };
      (result.data ?? []).forEach((ticket, index) => {
        const token = batch[index];
        if (ticket.status === 'ok') sentUsers.add(token.user_id);
        if (ticket.details?.error === 'DeviceNotRegistered') invalidTokenIds.push(token.id);
      });
    } catch (error) {
      console.error('Expo proximity push request failed:', error);
    }
  }

  if (invalidTokenIds.length > 0) {
    await server.from('push_tokens').update({ is_active: false }).in('id', invalidTokenIds);
  }

  const sentNoticeIds = queued.filter(notice => sentUsers.has(notice.user_id)).map(notice => notice.id);
  if (sentNoticeIds.length > 0) {
    const { error } = await server
      .from('notifications')
      .update({ delivery_status: 'submitted', sent_at: new Date().toISOString() })
      .in('id', sentNoticeIds);
    if (error) return reply({ message: 'Push was sent but delivery status could not be saved.' }, 503);
  }

  return reply({ queued: queued.length, sent: sentNoticeIds.length, emailResults });
});
