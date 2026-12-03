import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';

const reply = (message: string, status: number) => Response.json({ message }, { status, headers: corsHeaders });

const passwordAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
function generateTemporaryPassword() {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => passwordAlphabet[byte % passwordAlphabet.length]).join('');
}

Deno.serve(async (request: Request) => {
  try {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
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
  if (!input || typeof input !== 'object') return reply('Invalid request.', 400);
  const payload = input as Record<string, unknown>;
  if (payload.action !== 'create-collector') return reply('Unsupported account action.', 400);
  if (typeof payload.fullName !== 'string' || !payload.fullName.trim() || payload.fullName.trim().length > 120) {
    return reply('Enter the collector name (up to 120 characters).', 400);
  }
  if (typeof payload.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email.trim()) || payload.email.length > 254) {
    return reply('Enter a valid email address.', 400);
  }
  const customPassword = typeof payload.password === 'string' ? payload.password.trim() : '';
  if (payload.password !== undefined && (typeof payload.password !== 'string' || (customPassword.length > 0 && (customPassword.length < 8 || customPassword.length > 128)))) {
    return reply('A custom password must be between 8 and 128 characters.', 400);
  }
  const email = (payload.email as string).trim().toLowerCase();
  const fullName = (payload.fullName as string).trim();
  const temporaryPassword = customPassword.length > 0
    ? customPassword
    : generateTemporaryPassword();

  const server = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth });
  const created = await server.auth.admin.createUser({
    email,
    password: temporaryPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (created.error || !created.data.user) {
    return reply('Could not create account. The email may already be registered.', 400);
  }

  const userId = created.data.user.id;
  const profile = await server.from('profiles').upsert({
    id: userId,
    full_name: fullName,
    role: 'collector',
    status: 'active',
  }, { onConflict: 'id' });
  if (profile.error) {
    console.error('Collector profile upsert failed:', profile.error);
    const cleanup = await server.auth.admin.deleteUser(userId);
    return reply(cleanup.error
      ? `Collector profile setup failed (${profile.error.code ?? 'database error'}): ${profile.error.message}. The new account may need administrator cleanup.`
      : `Collector profile setup failed (${profile.error.code ?? 'database error'}): ${profile.error.message}. The partial account was removed; you can retry.`, 500);
  }

  const notice = await server.from('notifications').insert({
    user_id: userId,
    title: 'Collector account ready',
    message: [
      `Hello ${fullName},`,
      'Your collector account was created by the administrator and is now active.',
      `Email: ${email}`,
      `Temporary password: ${temporaryPassword}`,
      'Keep these sign-in details private.',
    ].join('\n'),
    type: 'account',
  });
  if (notice.error) {
    console.error('Collector account notification insert failed:', notice.error);
    const cleanup = await server.auth.admin.deleteUser(userId);
    return reply(cleanup.error
      ? `Collector notification setup failed (${notice.error.code ?? 'database error'}): ${notice.error.message}. The new account may need administrator cleanup.`
      : `Collector notification setup failed (${notice.error.code ?? 'database error'}): ${notice.error.message}. The partial account was removed; you can retry.`, 500);
  }

  return Response.json({ userId, email, temporaryPassword }, { status: 201, headers: corsHeaders });
  } catch (error) {
    console.error('manage-users request failed:', error);
    return reply('Could not finish collector account creation. Check the manage-users Edge Function logs.', 500);
  }
});
