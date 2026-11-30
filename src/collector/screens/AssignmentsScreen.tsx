import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { filterRouteResidences } from '@/shared/utils/residenceFilters';
import { styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';

const filters = [
  { key: 'all', label: 'All' },
  { key: 'upcoming', label: 'Scheduled / Active' },
  { key: 'done', label: 'Completed' },
] as const;

export default function CollectorAssignmentsScreen() {
  const { assignments, residences, loading, failed } = useCollectorData();
  const [filter, setFilter] = useState<(typeof filters)[number]['key']>('all');

  const visible = assignments.filter(item => {
    const status = item.trip?.status ?? item.schedule?.status ?? 'scheduled';
    if (filter === 'upcoming') return status === 'scheduled' || status === 'active' || status === 'paused';
    if (filter === 'done') return status === 'completed' || status === 'cancelled';
    return true;
  });

  return (
    <View style={c.assignmentPage}>
      <PageHeading title="Assignments" description="Assigned routes, trucks, schedules, and service areas" />

      <View style={c.assignmentSegmented}>
        {filters.map(option => {
          const selected = filter === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              onPress={() => setFilter(option.key)}
              style={[c.assignmentSegmentItem, selected && c.assignmentSegmentActive]}
            >
              <Text style={[c.assignmentSegmentText, selected && c.assignmentSegmentTextActive]}>{option.label}</Text>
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
          const pinnedStops = filterRouteResidences(residences, {
            areaId: item.area?.id ?? item.route?.area_id,
            areaName: item.area?.name,
            barangays: item.route?.barangays,
          });
          return (
            <View key={item.id} style={[c.assignmentCard, isCompleted && c.assignmentCardMuted]}>
              <View style={base.spread}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={c.assignmentTitle}>{item.route?.route_name ?? 'Assigned Route'}</Text>
                  <Text style={c.assignmentArea}>{item.area?.name ?? 'Service area'}</Text>
                </View>
                <View style={[c.assignmentStatus, isCompleted && c.assignmentStatusDone]}>
                  <View style={[c.assignmentStatusDot, isCompleted && c.assignmentStatusDotDone]} />
                  <Text style={[c.assignmentStatusText, isCompleted && c.assignmentStatusTextDone]}>
                    {status === 'active' ? 'Active' : status === 'paused' ? 'Paused' : isCompleted ? 'Completed' : 'Scheduled'}
                  </Text>
                </View>
              </View>

              <Text style={c.assignmentHint}>
                {item.area?.description ?? 'Auto-populated from registered resident pickup locations'}
              </Text>

              <View style={c.assignmentDetails}>
                <SummaryRow
                  label="Shift window"
                  value={
                  item.schedule
                    ? `${item.schedule.collection_date} · ${item.schedule.start_time.slice(0, 5)}–${item.schedule.end_time.slice(0, 5)}`
                    : '—'
                  }
                />
                <SummaryRow
                  label="Assigned truck"
                  value={item.truck ? `${item.truck.truck_number} (${item.truck.plate_number})` : '—'}
                />
                <SummaryRow
                  label="Pinned stops"
                  value={`${pinnedStops.length} ${pinnedStops.length === 1 ? 'residence' : 'residences'}`}
                  last
                />
              </View>

              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.replace({ pathname: '/collector/active', params: { assignmentId: item.id } })
                }
                style={({ pressed }) => [
                  c.assignmentAction,
                  isCompleted && c.assignmentActionDone,
                  pressed && base.buttonPressed,
                ]}
              >
                <Text style={[c.assignmentActionText, isCompleted && c.assignmentActionTextDone]}>
                  {status === 'active' || status === 'paused' ? 'Resume Route' : 'Open in Active Collection'}
                </Text>
              </Pressable>
            </View>
          );
        })
      )}
    </View>
  );
}
