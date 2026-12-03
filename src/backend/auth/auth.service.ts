import { FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Role = Profile['role'];

export async function getProfile(client: Client, id: string): Promise<Profile> {
  const { data, error } = await client.from('profiles').select('*').eq('id', id).single();
  if (error) {
    if (error.code === 'PGRST116') {
      throw new Error('Your account has no profile in this Supabase project. Ask an administrator to restore or recreate the account profile.');
    }
    if (error.code === '42501' || error.code === 'PGRST301') {
      throw new Error('Supabase denied access to your account profile. Check the profiles SELECT permission and profile_read policy in schema.sql.');
    }
    if (error.message.toLowerCase().includes('fetch')) {
      throw new Error('Could not connect to Supabase. Check your internet connection and the app’s Supabase URL.');
    }
    throw new Error(`Could not load your account profile (${error.code || 'unknown'}): ${error.message}`);
  }
  return data;
}

export function requireAccess(profile: Profile, role?: Role) {
  if (profile.status === 'pending') throw new Error('Your account is waiting for administrator approval.');
  if (profile.status !== 'active') throw new Error('Your account is unavailable. Contact your administrator.');
  if (role && profile.role !== role) throw new Error('This account does not have ' + role + ' access.');
  return profile;
}

export async function login(client: Client, email: string, password: string, role?: Role) {
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  try {
    return requireAccess(await getProfile(client, data.user.id), role);
  } catch (error) {
    await logout(client);
    throw error;
  }
}

export async function logout(client: Client) {
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

// Call with an isolated client so an auto-confirmed signup or recovery cannot replace the main session.
export async function registerResident(client: Client, email: string, password: string, fullName?: string, requestedRole?: Role) {
  const { data, error } = await client.auth.signUp({
    email: email.trim(), password,
    options: { data: {
      ...(fullName && { full_name: fullName.trim() }),
      ...(requestedRole && { requested_role: requestedRole }),
    } },
  });
  if (error) throw error;
  if (data.session) await logout(client);
}

export async function requestPasswordReset(client: Client, email: string) {
  const { error } = await client.auth.resetPasswordForEmail(email.trim());
  if (error) throw error;
}

export async function verifyRecoveryCode(client: Client, email: string, code: string) {
  const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'recovery' });
  if (error) throw error;
}

export async function finishPasswordReset(client: Client, password: string) {
  const { error } = await client.auth.updateUser({ password });
  if (error) throw error;
  await logout(client);
}

export async function provisionAccount(client: Client, userId: string, role: Role, status: Profile['status']) {
  const { error } = await client.rpc('set_account_access', {
    target_id: userId, requested_role: role, requested_status: status,
  });
  if (error) throw error;
}

export type CreatedCollectorCredentials = {
  userId: string;
  email: string;
  temporaryPassword: string;
};

export async function createCollectorAccount(
  client: Client,
  input: { fullName: string; email: string; password?: string },
): Promise<CreatedCollectorCredentials> {
  const { data, error } = await client.functions.invoke<CreatedCollectorCredentials>('manage-users', {
    body: {
      action: 'create-collector',
      fullName: input.fullName.trim(),
      email: input.email.trim(),
      ...(input.password?.trim() ? { password: input.password.trim() } : {}),
    },
  });
  if (error instanceof FunctionsFetchError) {
    throw new Error('Could not reach the manage-users Edge Function. Check the connection, CORS response, and that this function is deployed to the Supabase project configured in the app.');
  }
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => null) as { message?: string } | null;
    throw new Error(body?.message || error.message);
  }
  if (error) throw new Error(error.message || 'Could not create collector account.');
  if (!data?.userId || !data.temporaryPassword) {
    throw new Error((data as { message?: string } | null)?.message || 'Collector function returned an incomplete response.');
  }
  return data;
}
