import { Text, View } from 'react-native';
import type { Database } from '@/backend/database.types';
import { Card } from './Card';
import { styles as s } from '../styles/portal.styles';

type AnnouncementRow = Database['public']['Tables']['announcements']['Row'];

export function AnnouncementsCard({
  title = 'Announcements',
  items,
}: {
  title?: string;
  items: AnnouncementRow[];
}) {
  return (
    <Card title={title}>
      {items.length === 0 ? (
        <Text style={s.muted}>No announcements available.</Text>
      ) : (
        items.map((item, index) => (
          <View key={item.id} style={[s.listItem, index === items.length - 1 && s.lineLast]}>
            <Text style={s.itemTitle}>{item.title}</Text>
            <Text style={s.itemBody}>{item.content}</Text>
          </View>
        ))
      )}
    </Card>
  );
}
