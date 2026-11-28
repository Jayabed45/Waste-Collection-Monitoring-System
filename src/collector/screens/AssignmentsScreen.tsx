import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';

const filters = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Scheduled / Active' },
  { key: 'done', label: 'Completed' },
] as const;

export default function CollectorAssignmentsScreen() {
  const { assignments, loading, failed } = useCollectorData();
  const [filter, setFilter] = useState<(typeof filters)[number]['key']>('all');

  const visible = assignments.filter(item => {
    const status = item.trip?.status ?? item.schedule?.status ?? 'scheduled';
    if (filter === 'upcoming') return status === 'scheduled' || status === 'active' || status === 'paused';
    if (filter === 'done') return status === 'completed' || status === 'cancelled';
    return true;
  });

  return (
    <>
      <PageHeading title="Assignments" description="Assigned routes, trucks, schedules, and service areas" />

      <View style={c.segmented}>
        {filters.map(option => {
          const selected = filter === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              onPress={() => setFilter(option.key)}
              style={[c.segmentItem, selected && c.segmentActive]}
            >
              <Text style={[c.segmentText, selected && c.segmentTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {failed && <Text style={base.muted}>Assigned tasks could not be loaded.</Text>}

      {loading && assignments.length === 0 ? (
        <Card title="Dispatch Tasks">
          <Text style={base.muted}>Loading assignments…</Text>
        </Card>
      ) : visible.length === 0 ? (
        <Card title="Dispatch Tasks">
          <Text style={base.muted}>No assignments match this filter.</Text>
        </Card>
      ) : (
        visible.map(item => {
          const status = item.trip?.status ?? item.schedule?.status ?? 'scheduled';
          const isCompleted = status === 'completed' || status === 'cancelled';
          return (
            <View key={item.id} style={[c.taskCard, isCompleted && c.taskCardMuted]}>
              <View style={base.spread}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={base.heading}>{item.route?.route_name ?? 'Assigned Route'}</Text>
                  <Text style={base.muted}>{item.area?.name ?? 'Service area'}</Text>
                </View>
                <StatusBadge status={status} />
              </View>

              {item.area?.description ? <Text style={base.itemBody}>{item.area.description}</Text> : null}

              <SummaryRow
                label="Shift window"
                value={
                  item.schedule
                    ? `${item.schedule.collection_date} · ${item.schedule.start_time.slice(0, 5)}–${item.schedule.end_time.slice(0, 5)}`
                    : '—'
                }
              />
              <SummaryRow label="Waste stream" value={item.schedule?.waste_type ?? '—'} />
              <SummaryRow
                label="Assigned truck"
                value={item.truck ? `${item.truck.truck_number} (${item.truck.plate_number})` : '—'}
                last
              />

              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.replace({ pathname: '/collector/active', params: { assignmentId: item.id } })
                }
                style={({ pressed }) => [
                  isCompleted ? base.secondaryButton : base.primaryButton,
                  pressed && base.buttonPressed,
                ]}
              >
                <Text style={isCompleted ? base.secondaryButtonText : base.primaryButtonText}>
                  {status === 'active' || status === 'paused' ? 'Resume Route' : 'Open in Active Collection'}
                </Text>
              </Pressable>
            </View>
          );
        })
      )}
    </>
  );
}
