import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];

export type NotificationRow = Tables['notifications']['Row'];
export type ReportRow = Tables['reports']['Row'];

export async function saveResidentPushToken(
  client: Client,
  userId: string,
  token: string,
  platform: 'ios' | 'android',
): Promise<void> {
  const { error } = await client.from('push_tokens').upsert({
    user_id: userId,
    expo_push_token: token,
    platform,
    is_active: true,
  }, { onConflict: 'expo_push_token' });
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

export async function listUserReports(client: Client, userId: string): Promise<ReportRow[]> {
  const { data, error } = await client
    .from('reports')
    .select('*')
    .eq('reported_by', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return data ?? [];
}

export async function createUserReport(
  client: Client,
  input: { userId: string; category: string; description: string; imageUrl?: string },
): Promise<ReportRow> {
  const category = input.category.trim();
  const description = input.description.trim();
  const imageUrl = input.imageUrl?.trim() || null;
  if (!category) throw new Error('Select a report category.');
  if (!description) throw new Error('Enter a description of the issue.');

  const { data, error } = await client
    .from('reports')
    .insert({
      reported_by: input.userId,
      category,
      description,
      image_url: imageUrl,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not submit report. Please try again.');
  return data;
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
