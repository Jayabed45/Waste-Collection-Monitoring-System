import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Database } from '@/backend/database.types';
import { Card } from './Card';
import { PageHeading } from './PageHeading';
import { StatusBadge } from './StatusBadge';
import { useNotifications } from '../data/useNotifications';
import { styles as s } from '../styles/portal.styles';

type AnnouncementRow = Database['public']['Tables']['announcements']['Row'];

export function AlertsView({
  description,
  filters,
  announcements,
}: {
  description: string;
  filters: readonly { key: string; label: string }[];
  announcements: AnnouncementRow[];
}) {
  const { items, loading, unreadCount, markRead } = useNotifications();
  const [filter, setFilter] = useState(filters[0]?.key ?? 'all');

  const filteredAlerts = items.filter(item => {
    if (filter === 'all') return true;
    return item.type.toLowerCase().includes(filter);
  });

  return (
    <>
      <PageHeading title="Notifications" description={description} />

      <View style={s.chipRow}>
        {filters.map(option => {
          const selected = filter === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              onPress={() => setFilter(option.key)}
              style={[s.chip, selected && s.chipSelected]}
            >
              <Text style={[s.chipText, selected && s.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {filter !== 'announcement' && (
        <Card title={`Alerts${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}>
          {loading && items.length === 0 ? (
            <Text style={s.muted}>Loading notifications…</Text>
          ) : filteredAlerts.length === 0 ? (
            <Text style={s.muted}>No alerts in this category yet.</Text>
          ) : (
            filteredAlerts.map((item, index) => (
              <View key={item.id} style={[s.listItem, index === filteredAlerts.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <Text style={s.itemTitle}>{item.title}</Text>
                  {!item.is_read ? (
                    <Pressable accessibilityRole="button" hitSlop={8} onPress={() => markRead(item.id)}>
                      <Text style={s.link}>Mark read</Text>
                    </Pressable>
                  ) : (
                    <StatusBadge status="read" />
                  )}
                </View>
                <Text style={s.itemBody}>{item.message}</Text>
                <Text style={s.muted}>{new Date(item.created_at).toLocaleString()}</Text>
              </View>
            ))
          )}
        </Card>
      )}

      {(filter === 'all' || filter === 'announcement') && (
        <Card title="Admin Announcements">
          {announcements.length === 0 ? (
            <Text style={s.muted}>No announcements published yet.</Text>
          ) : (
            announcements.map((item, index) => (
              <View key={item.id} style={[s.listItem, index === announcements.length - 1 && s.lineLast]}>
                <Text style={s.itemTitle}>{item.title}</Text>
                <Text style={s.itemBody}>{item.content}</Text>
                {item.published_at ? (
                  <Text style={s.muted}>{new Date(item.published_at).toLocaleDateString()}</Text>
                ) : null}
              </View>
            ))
          )}
        </Card>
      )}
    </>
  );
}
