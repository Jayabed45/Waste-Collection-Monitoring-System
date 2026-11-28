import { Pressable, Text, View } from 'react-native';

import { Card } from './Card';
import type { NotificationItem } from '../data/useNotifications';
import { styles as s } from '../styles/portal.styles';

export function NotificationsPanel({
  items,
  loading,
  onMarkRead,
}: {
  items: NotificationItem[];
  loading: boolean;
  onMarkRead: (id: string) => void;
}) {
  return (
    <Card title="Notifications">
      {loading && items.length === 0 ? (
        <Text style={s.muted}>Loading notifications…</Text>
      ) : items.length === 0 ? (
        <Text style={s.muted}>No notifications yet.</Text>
      ) : (
        items.map((item, index) => (
          <View key={item.id} style={[s.listItem, index === items.length - 1 && s.lineLast]}>
            <View style={s.spread}>
              <Text style={s.itemTitle}>{item.title}</Text>
              {!item.is_read && (
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onMarkRead(item.id)}>
                  <Text style={s.link}>Mark read</Text>
                </Pressable>
              )}
            </View>
            <Text style={s.itemBody}>{item.message}</Text>
          </View>
        ))
      )}
    </Card>
  );
}
