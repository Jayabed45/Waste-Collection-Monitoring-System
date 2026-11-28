import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getNotifications } from './getNotifications';
import { styles } from './notificationBanner.styles';

const enter = FadeInUp.duration(220).reduceMotion(ReduceMotion.System);
const exit = FadeOutUp.duration(160).reduceMotion(ReduceMotion.System);

export function NotificationBanner() {
  const { top } = useSafeAreaInsets();
  const [notice, setNotice] = useState<{ id: string; title: string; body: string | null } | null>(null);

  useEffect(() => {
    const notifications = getNotifications();
    if (!notifications) return;
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
      }),
    });
    const subscription = notifications.addNotificationReceivedListener(({ request }) => {
      if (AppState.currentState !== 'active') return;
      setNotice({ id: request.identifier, title: request.content.title || 'Waste Collection', body: request.content.body });
    });
    return () => {
      subscription.remove();
      notifications.setNotificationHandler(null);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);

  if (!notice) return null;
  return (
    <Animated.View key={notice.id} entering={enter} exiting={exit} style={[styles.banner, { top: top + 6 }]}>
      <View accessibilityRole="alert" style={styles.content}>
        <Text numberOfLines={2} style={styles.title}>{notice.title}</Text>
        {notice.body && <Text numberOfLines={3} style={styles.body}>{notice.body}</Text>}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={() => setNotice(null)} style={styles.dismiss}>
        <Text style={styles.close}>×</Text>
      </Pressable>
    </Animated.View>
  );
}
