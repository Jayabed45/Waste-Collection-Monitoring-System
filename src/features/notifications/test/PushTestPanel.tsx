import Constants from 'expo-constants';
import { getNotifications } from '../getNotifications';
import type { EventSubscription } from 'expo-modules-core';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text } from 'react-native';

import { Card } from '@/admin/components/Card';
import { styles as s } from '@/admin/styles/admin.styles';
import { sendTestPush, testChannel } from './sendTestPush';

export function PushTestPanel() {
  const [message, setMessage] = useState('Send a remote test notification to this phone.');
  const [busy, setBusy] = useState(false);
  const subscription = useRef<EventSubscription | null>(null);
  const mounted = useRef(true);
  const running = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      subscription.current?.remove();
    };
  }, []);

  async function test() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage('Preparing notification…');
    try {
      const notifications = getNotifications();
      if (!notifications) {
        throw new Error('Open the development build on a physical Android phone or iPhone to run this test.');
      }
      const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId) throw new Error('The development build needs an EAS project ID.');
      if (Platform.OS === 'android') {
        await notifications.setNotificationChannelAsync(testChannel, {
          name: 'Admin push tests', importance: notifications.AndroidImportance.HIGH,
        });
      }
      const current = await notifications.getPermissionsAsync();
      const permission = current.granted ? current : await notifications.requestPermissionsAsync();
      if (!permission.granted) throw new Error('Allow notifications in the phone’s app settings, then retry.');
      const token = await notifications.getExpoPushTokenAsync({ projectId });
      if (!mounted.current) return;
      const testId = 'admin-test-' + Date.now();
      let received = false;
      subscription.current?.remove();
      subscription.current = notifications.addNotificationReceivedListener(notification => {
        if (notification.request.content.data?.testId === testId) {
          received = true;
          setMessage('Confirmed: this phone received the test push.');
        }
      });
      setMessage('Sending through Expo…');
      const ticket = await sendTestPush(token.data, testId);
      if (mounted.current && !received) setMessage('Expo accepted the push. Waiting for this phone. Ticket: ' + ticket);
    } catch (error) {
      if (mounted.current) setMessage(error instanceof Error ? error.message : 'Push test failed. Please retry.');
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <Card title="Notifications">
    <Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>
    <Pressable accessibilityRole="button" disabled={busy} style={s.pushTestButton} onPress={test}>
      <Text style={s.link}>{busy ? 'Testing…' : 'Test push on this phone'}</Text>
    </Pressable>
  </Card>;
}
