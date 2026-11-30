import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { styles as s } from '@/shared/styles/portal.styles';
import { useResidentData } from '../data/useResidentData';

function upcomingDays(count = 7) {
  const days: { iso: string; day: string; dateNum: string }[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const next = new Date(now);
    next.setDate(now.getDate() + i);
    const iso = next.toISOString().slice(0, 10);
    days.push({
      iso,
      day: next.toLocaleDateString(undefined, { weekday: 'short' }),
      dateNum: String(next.getDate()),
    });
  }
  return days;
}

export default function ResidentSchedulesScreen() {
  const { area, schedules, loading, failed } = useResidentData();
  const [selectedDay, setSelectedDay] = useState<string>('all');

  const days = upcomingDays(7);
  const scheduledDates = new Set(schedules.map(item => item.collection_date));

  const filtered = schedules.filter(item => {
    const matchesDay = selectedDay === 'all' || item.collection_date === selectedDay;
    return matchesDay;
  });

  return (
    <>
      <PageHeading
        title="Schedules"
        description={area ? `${area.name} · Upcoming collection schedule` : 'Collection calendar'}
      />

      {failed && <Text style={s.muted}>Schedule data could not be loaded.</Text>}

      <Card title="Collection Calendar (Next 7 Days)">
        <View style={s.chipRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedDay('all')}
            style={[s.chip, selectedDay === 'all' && s.chipSelected]}
          >
            <Text style={[s.chipText, selectedDay === 'all' && s.chipTextSelected]}>All days</Text>
          </Pressable>
          {days.map(day => {
            const selected = selectedDay === day.iso;
            const hasPickup = scheduledDates.has(day.iso);
            return (
              <Pressable
                key={day.iso}
                accessibilityRole="button"
                onPress={() => setSelectedDay(day.iso)}
                style={[s.chip, selected && s.chipSelected, { alignItems: 'center', minWidth: 52 }]}
              >
                <Text style={[s.muted, selected && s.chipTextSelected]}>{day.day}</Text>
                <Text style={[s.chipText, selected && s.chipTextSelected]}>{day.dateNum}</Text>
                {hasPickup && <View style={s.metricStatusDot} />}
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card title="Upcoming Collections">
        {loading && schedules.length === 0 ? (
          <Text style={s.muted}>Loading collection schedules…</Text>
        ) : filtered.length === 0 ? (
          <Text style={s.muted}>No schedules match the selected day.</Text>
        ) : (
          filtered.map((item, index) => (
            <View key={item.id} style={[s.listItem, index === filtered.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{item.routeName}</Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={s.itemBody}>
                {item.collection_date} · {item.start_time.slice(0, 5)}–{item.end_time.slice(0, 5)}
              </Text>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
