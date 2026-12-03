import Constants from 'expo-constants';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { savePushToken } from '@/backend/services/portal.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';
import { getNotifications } from './getNotifications';

export function RolePushRegistration() {
  const { profile } = useAuthSession();

  useEffect(() => {
    let active = true;
    const userId = profile?.status === 'active' ? profile.id : null;
    const platform = Platform.OS;
    if (!userId || !supabase || (platform !== 'ios' && platform !== 'android')) {
      return () => { active = false; };
    }
    const pushPlatform: 'ios' | 'android' = platform === 'ios' ? 'ios' : 'android';

    async function register() {
      const notifications = getNotifications();
      if (!notifications) return;
      try {
        if (platform === 'android') {
          await notifications.setNotificationChannelAsync('collection-updates', {
            name: 'Collection updates',
            importance: notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
          });
        }

        const current = await notifications.getPermissionsAsync();
        const permission = current.granted ? current : await notifications.requestPermissionsAsync();
        if (!permission.granted) return;

        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
        if (!projectId) throw new Error('Expo project ID is missing from the app configuration.');
        const token = (await notifications.getExpoPushTokenAsync({ projectId })).data;
        if (!active || !supabase || typeof token !== 'string' || token.length === 0) return;

        await savePushToken(supabase, token, pushPlatform);
        const { error } = await supabase.functions.invoke('deliver-user-notifications', { body: {} });
        if (error) console.warn('Could not deliver queued notifications after push registration:', error.message);
      } catch (error) {
        if (active) console.warn('Could not register push notifications:', error);
      }
    }

    void register();
    return () => { active = false; };
  }, [profile?.id, profile?.role, profile?.status]);

  return null;
}
