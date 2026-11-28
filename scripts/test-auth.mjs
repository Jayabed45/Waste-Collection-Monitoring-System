import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { login, logout, registerResident, requestPasswordReset, verifyRecoveryCode, finishPasswordReset } from '../src/backend/auth/auth.service.ts';

// Exercise the actual supabase-js password/session flow with deterministic HTTP responses.
function fixture(role, status = 'active') {
  const calls = [];
  const user = { id: 'd79b4ae2-7909-4dcd-a2d7-fe54aa4e0a15', email: 'person@example.test' };
  const session = { user, token_type: 'bearer', access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600 };
  const client = createClient('https://auth.example.test', 'test-publishable', {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      const path = new URL(url).pathname;
      calls.push([path, options.body && JSON.parse(options.body)]);
      if (path.endsWith('/token') || path.endsWith('/verify')) return Response.json(session);
      if (path.endsWith('/profiles')) return Response.json({ id: user.id, role, status });
      if (path.endsWith('/signup') || path.endsWith('/user')) return Response.json(user);
      if (path.endsWith('/logout') || path.endsWith('/recover')) return Response.json({});
      throw new Error('Unexpected request ' + path);
    } },
  });
  return { client, calls };
}

for (const role of ['resident', 'collector', 'admin']) {
  test(role + ' email login, refresh and logout', async () => {
    const { client } = fixture(role);
    assert.equal((await login(client, 'person@example.test', 'example', role)).role, role);
    assert.ok((await client.auth.refreshSession()).data.session);
    await logout(client);
    assert.equal((await client.auth.getSession()).data.session, null);
  });
}
for (const [role, status, expected] of [
  ['resident', 'active', /admin access/], ['collector', 'pending', /approval/],
  ['admin', 'inactive', /unavailable/], ['admin', 'suspended', /unavailable/],
]) {
  test(role + ' ' + status + ' cannot enter admin', async () => {
    const { client } = fixture(role, status);
    await assert.rejects(login(client, 'person@example.test', 'example', 'admin'), expected);
    assert.equal((await client.auth.getSession()).data.session, null);
  });
}
test('resident signup sends no role; recovery verifies the email code before updating the password', async () => {
  const { client, calls } = fixture('resident');
  await registerResident(client, 'person@example.test', 'example-password');
  assert.deepEqual(calls[0][1].data, {});
  await requestPasswordReset(client, 'person@example.test');
  await verifyRecoveryCode(client, 'person@example.test', '001234');
  await finishPasswordReset(client, 'new-example-password');
  assert.deepEqual(calls.map(([path]) => path.split('/').at(-1)), ['signup','recover','verify','user','logout']);
});

test('registration sends the full name as display metadata only', async () => {
  const { client, calls } = fixture('resident');
  await registerResident(client, ' person@example.test ', 'example-password', ' Test Resident ');
  assert.equal(calls[0][1].email, 'person@example.test');
  assert.deepEqual(calls[0][1].data, { full_name: 'Test Resident' });
});

for (const role of ['admin', 'resident', 'collector']) {
  test(role + ' selection is sent as a request only', async () => {
    const { client, calls } = fixture('resident', 'pending');
    await registerResident(client, 'person@example.test', 'example-password', 'Test', role);
    assert.deepEqual(calls[0][1].data, { full_name: 'Test', requested_role: role });
  });
}
