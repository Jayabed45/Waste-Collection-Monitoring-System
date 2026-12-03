import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];

export type NotificationRow = Tables['notifications']['Row'];
export async function savePushToken(
  client: Client,
  token: string,
  platform: 'ios' | 'android',
): Promise<void> {
  const { error } = await client.rpc('register_push_token', {
    token_value: token,
    platform_value: platform,
  });
  if (error) throw error;
}

export async function listNotifications(client: Client, userId: string): Promise<NotificationRow[]> {
  const { data, error } = await client
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(15);
  if (error) throw error;
  return data ?? [];
}

export async function markNotificationRead(client: Client, notificationId: string): Promise<void> {
  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
  if (error) throw error;
}

export async function updateProfileDetails(
  client: Client,
  userId: string,
  input: { fullName: string; phoneNumber?: string },
): Promise<void> {
  const fullName = input.fullName.trim();
  if (!fullName) throw new Error('Full name cannot be empty.');
  const { error } = await client
    .from('profiles')
    .update({
      full_name: fullName,
      phone_number: input.phoneNumber?.trim() || null,
    })
    .eq('id', userId);
  if (error) throw new Error('Could not save profile changes.');
}
