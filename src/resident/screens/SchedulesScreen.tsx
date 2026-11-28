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
  const [selectedWaste, setSelectedWaste] = useState<string>('All');

  const days = upcomingDays(7);
  const scheduledDates = new Set(schedules.map(item => item.collection_date));
  const wasteTypes = ['All', ...Array.from(new Set(schedules.map(item => item.waste_type)))];

  const filtered = schedules.filter(item => {
    const matchesDay = selectedDay === 'all' || item.collection_date === selectedDay;
    const matchesWaste = selectedWaste === 'All' || item.waste_type === selectedWaste;
    return matchesDay && matchesWaste;
  });

  return (
    <>
      <PageHeading
        title="Schedules"
        description={area ? `${area.name} · Upcoming pickups and waste categories` : 'Collection calendar & waste categories'}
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

      <Card title="Waste Categories">
        <View style={s.chipRow}>
          {wasteTypes.map(type => {
            const selected = selectedWaste === type;
            return (
              <Pressable
                key={type}
                accessibilityRole="button"
                onPress={() => setSelectedWaste(type)}
                style={[s.chip, selected && s.chipSelected]}
              >
                <Text style={[s.chipText, selected && s.chipTextSelected]}>{type}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card title="Upcoming Collections">
        {loading && schedules.length === 0 ? (
          <Text style={s.muted}>Loading collection schedules…</Text>
        ) : filtered.length === 0 ? (
          <Text style={s.muted}>No schedules match the selected day or category.</Text>
        ) : (
          filtered.map((item, index) => (
            <View key={item.id} style={[s.listItem, index === filtered.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{item.waste_type} · {item.routeName}</Text>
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
