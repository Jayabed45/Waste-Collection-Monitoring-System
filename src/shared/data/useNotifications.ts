import { useCallback, useState } from 'react';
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
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !profile) return;
    setLoading(true);
    try {
      setItems(await listNotifications(supabase, profile.id));
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function markRead(id: string) {
    if (!supabase) return;
    await markNotificationRead(supabase, id);
    setItems(previous => previous.map(item => (item.id === id ? { ...item, is_read: true } : item)));
  }

  return {
    items,
    loading,
    unreadCount: items.filter(item => !item.is_read).length,
    markRead,
    reload: load,
  };
}
