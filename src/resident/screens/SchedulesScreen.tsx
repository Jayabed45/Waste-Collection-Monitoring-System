import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { formatPhilippinesWallTime, philippinesDateISO } from '@/shared/utils/philippinesTime';
import { styles as s } from '@/shared/styles/portal.styles';
import { useResidentData } from '../data/useResidentData';

function upcomingDays(count = 7) {
  const days: { iso: string; day: string; dateNum: string }[] = [];
  const [year, month, date] = philippinesDateISO().split('-').map(Number);
  for (let i = 0; i < count; i++) {
    const next = new Date(Date.UTC(year, month - 1, date + i));
    const iso = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
    days.push({
      iso,
      day: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(next),
      dateNum: String(next.getUTCDate()),
    });
  }
  return days;
}

export default function ResidentSchedulesScreen() {
  const { area, schedules, loading, failed } = useResidentData();
  const [selectedDay, setSelectedDay] = useState<string>('all');

  const days = upcomingDays(7);
  const todayIso = philippinesDateISO();
  const upcomingSchedules = schedules.filter(item =>
    item.status === 'scheduled' && item.isAssigned && item.collection_date >= todayIso,
  );
  const scheduledDates = new Set(upcomingSchedules.map(item => item.collection_date));
  const filtered = upcomingSchedules.filter(item =>
    selectedDay === 'all' || item.collection_date === selectedDay,
  );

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
                accessibilityLabel={`${day.day}, ${day.dateNum}${hasPickup ? ', collection scheduled' : ''}`}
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
        {loading && upcomingSchedules.length === 0 ? (
          <Text style={s.muted}>Loading collection schedules…</Text>
        ) : filtered.length === 0 ? (
          <Text style={s.muted}>No assigned collections match the selected day.</Text>
        ) : (
          filtered.map((item, index) => (
            <View key={item.id} style={[s.listItem, index === filtered.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{item.routeName}</Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={s.itemBody}>
                {item.collection_date} · {formatPhilippinesWallTime(item.start_time)}–{formatPhilippinesWallTime(item.end_time)} PHT
              </Text>
              <Text style={s.muted}>Assigned collector: {item.collectorName ?? 'Name unavailable'}</Text>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
