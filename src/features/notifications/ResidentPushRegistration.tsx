import Constants from 'expo-constants';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { saveResidentPushToken } from '@/backend/services/portal.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';
import { getNotifications } from './getNotifications';

export function ResidentPushRegistration() {
  const { profile } = useAuthSession();

  useEffect(() => {
    let active = true;
    const userId = profile?.role === 'resident' ? profile.id : null;
    if (!userId || !supabase || (Platform.OS !== 'ios' && Platform.OS !== 'android')) {
      return () => { active = false; };
    }

    async function register() {
      const notifications = getNotifications();
      if (!notifications) return;
      try {
        if (Platform.OS === 'android') {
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
        const pushToken = await notifications.getExpoPushTokenAsync({ projectId });
        const token = pushToken.data;
        if (!active || !supabase || typeof token !== 'string' || token.length === 0) return;

        if (Platform.OS === 'ios' || Platform.OS === 'android') {
          await saveResidentPushToken(supabase, userId!, token, Platform.OS);
        }
      } catch (error) {
        if (active) console.warn('Could not register resident push notifications:', error);
      }
    }

    void register();
    return () => { active = false; };
  }, [profile?.id, profile?.role]);

  return null;
}
