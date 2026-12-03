import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2.119.2/cors';
import { sendSmtpEmail } from '../_shared/smtp-email.ts';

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
  const server = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth });

  if (payload.action === 'approve-account') {
    const userId = typeof payload.userId === 'string' ? payload.userId : '';
    const role = payload.role;
    if (!userId || !['resident', 'collector', 'admin'].includes(String(role))) {
      return reply('Choose a valid account and role.', 400);
    }
    const accountProfile = await caller.from('profiles').select('full_name').eq('id', userId).maybeSingle();
    if (accountProfile.error || !accountProfile.data) return reply('Could not find the account to approve.', 404);
    const approval = await caller.rpc('set_account_access', {
      target_id: userId,
      requested_role: role as 'resident' | 'collector' | 'admin',
      requested_status: 'active',
    });
    if (approval.error) {
      console.error('Account approval failed:', approval.error);
      return reply(`Could not approve account (${approval.error.code ?? 'database error'}): ${approval.error.message}`, 403);
    }
    const identity = await server.auth.admin.getUserById(userId);
    if (identity.error || !identity.data.user?.email) {
      console.error('Approved account has no readable email:', identity.error);
      return Response.json({ userId, emailSent: false, emailError: 'Account was approved, but its email address could not be read.' }, { status: 200, headers: corsHeaders });
    }
    const fullName = String(accountProfile.data.full_name ?? '').trim() || 'there';
    try {
      await sendSmtpEmail({
        to: identity.data.user.email,
        subject: 'Your Waste Collection account is approved',
        body: [
          `Hello ${fullName},`,
          '',
          `Your ${String(role)} account has been approved by the administrator and is now active.`,
          'You can sign in to the Waste Collection app using the email address and password you registered with.',
          '',
          'Thank you,',
          'Waste Collection Administration',
        ].join('\n'),
      });
      return Response.json({ userId, emailSent: true }, { status: 200, headers: corsHeaders });
    } catch (error) {
      console.error('Approval email delivery failed:', error);
      return Response.json({
        userId,
        emailSent: false,
        emailError: error instanceof Error ? error.message : 'Email delivery failed. Check Gmail SMTP secrets and function logs.',
      }, { status: 200, headers: corsHeaders });
    }
  }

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
  }).select('id').single();
  if (notice.error || !notice.data) {
    console.error('Collector account notification insert failed:', notice.error);
    const cleanup = await server.auth.admin.deleteUser(userId);
    return reply(cleanup.error
      ? `Collector notification setup failed (${notice.error.code ?? 'database error'}): ${notice.error.message}. The new account may need administrator cleanup.`
      : `Collector notification setup failed (${notice.error.code ?? 'database error'}): ${notice.error.message}. The partial account was removed; you can retry.`, 500);
  }

  let emailSent = false;
  let emailError: string | undefined;
  try {
    await sendSmtpEmail({
      to: email,
      subject: 'Your Waste Collection collector account',
      body: [
        `Hello ${fullName},`,
        '',
        'The administrator created your collector account. It is active and ready to use.',
        `Email: ${email}`,
        `Temporary password: ${temporaryPassword}`,
        '',
        'Sign in to the Waste Collection app and keep this password private.',
        'If you did not expect this account, contact the system administrator.',
        '',
        'Waste Collection Administration',
      ].join('\n'),
    });
    emailSent = true;
    await server.from('notifications').update({
      email_delivery_status: 'sent',
      email_sent_at: new Date().toISOString(),
      email_error: null,
    }).eq('id', notice.data.id);
  } catch (error) {
    console.error('Collector account email delivery failed:', error);
    emailError = error instanceof Error ? error.message : 'Email delivery failed. Check Gmail SMTP secrets and function logs.';
    await server.from('notifications').update({
      email_delivery_status: 'failed',
      email_error: 'Email delivery failed. Check the Edge Function logs.',
    }).eq('id', notice.data.id);
  }

  return Response.json({ userId, email, temporaryPassword, emailSent, emailError }, { status: 201, headers: corsHeaders });
  } catch (error) {
    console.error('manage-users request failed:', error);
    return reply('Could not finish collector account creation. Check the manage-users Edge Function logs.', 500);
  }
});
