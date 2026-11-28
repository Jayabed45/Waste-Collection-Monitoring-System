import { Text, View } from 'react-native';
import type { TodayProgress } from '@/backend/services/admin.service';
import { styles as s } from '../styles/admin.styles';

export function CollectionStatusChart({ progress }: { progress?: TodayProgress }) {
  const completed = progress?.completed ?? 0;
  const inProgress = progress?.inProgress ?? 0;
  const pending = progress?.pending ?? 0;
  const total = completed + inProgress + pending;
  const hasData = total > 0;

  const rows = [
    { label: 'Completed', value: completed, color: '#248c36' },
    { label: 'In Progress', value: inProgress, color: '#b7e9ab' },
    { label: 'Pending', value: pending, color: '#dedfde' },
  ];

  return (
    <View style={s.row}>
      <View
        accessible
        accessibilityLabel={hasData ? `${total} collections today` : 'Collection status unavailable'}
        style={s.chart}
      >
        <View style={[s.ring, hasData && { borderColor: completed > 0 ? '#248c36' : '#b7e9ab' }]} />
        <Text style={s.number}>{hasData ? total : '—'}</Text>
        <Text style={s.muted}>{hasData ? 'Today' : 'No data'}</Text>
      </View>
      <View style={s.legend}>
        {rows.map(item => (
          <View key={item.label} style={s.row}>
            <View style={[s.dot, { backgroundColor: item.color }]} />
            <Text style={s.label}>{item.label}</Text>
            <Text style={s.valueText}>{hasData ? item.value : '—'}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
