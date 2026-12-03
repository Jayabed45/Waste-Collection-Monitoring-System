import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  listNotifications,
  markNotificationRead,
  type NotificationRow,
} from '@/backend/services/portal.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';

export type NotificationItem = NotificationRow;

export function useNotifications() {
  const { profile } = useAuthSession();
  const profileId = profile?.id;
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !profile) {
      setItems([]);
      setFailed(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setItems(await listNotifications(supabase, profile.id));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const client = supabase;
    if (!client || !profileId) return;
    const channel = client
      .channel(`resident-notifications-${profileId.slice(0, 8)}-${Math.random().toString(36).slice(2, 7)}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${profileId}`,
      }, payload => {
        const notice = payload.new as NotificationItem;
        setItems(previous => [notice, ...previous.filter(item => item.id !== notice.id)].slice(0, 15));
      })
      .subscribe();

    return () => { void client.removeChannel(channel); };
  }, [profileId]);

  async function markRead(id: string) {
    if (!supabase) return;
    try {
      await markNotificationRead(supabase, id);
      setItems(previous => previous.map(item => (item.id === id ? { ...item, is_read: true } : item)));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return {
    items,
    loading,
    failed,
    unreadCount: items.filter(item => !item.is_read).length,
    markRead,
    reload: load,
  };
}
