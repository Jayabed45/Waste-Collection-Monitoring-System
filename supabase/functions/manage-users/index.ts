import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (message: string, status: number) => Response.json({ message }, { status, headers: cors });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (request.method !== 'POST') return reply('Use POST.', 405);
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return reply('Sign in first.', 401);
  const url = Deno.env.get('SUPABASE_URL')!;
  const auth = { persistSession: false, autoRefreshToken: false };
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth, global: { headers: { Authorization: 'Bearer ' + token } },
  });
  const identity = await caller.auth.getUser(token);
  if (identity.error || !identity.data.user) return reply('Invalid session.', 401);
  const membership = await caller.from('admin_users').select('user_id')
    .eq('user_id', identity.data.user.id).maybeSingle<{ user_id: string }>();
  if (membership.error) return reply('Could not verify administrator access.', 503);
  if (!membership.data) return reply('Active administrator required.', 403);
  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== 'object' || !('email' in input) || typeof input.email !== 'string'
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()) || input.email.length > 254) {
    return reply('Enter a valid email address.', 400);
  }
  // Invitations always enter the pending-resident flow. The RPC checks the
  // caller again when the verified invitee is granted collector or admin access.
  const server = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth });
  const invitation = await server.auth.admin.inviteUserByEmail(input.email.trim());
  if (invitation.error) return reply('Invitation failed. Check if the account already exists or retry later.', 400);
  return Response.json({ userId: invitation.data.user.id }, { status: 201, headers: cors });
});
