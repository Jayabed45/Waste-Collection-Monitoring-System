import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatPhilippinesDateTime, formatPhilippinesTime, formatPhilippinesWallTime } from '@/shared/utils/philippinesTime';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { styles as s } from '../styles/admin.styles';

type CollectionReportTab = 'completed' | 'missed' | 'pending';

export default function ReportsScreen() {
  const { collectionLogs, completedTrips, pendingSchedules, loading, failed } = useAdminOperations();
  const [selectedTab, setSelectedTab] = useState<CollectionReportTab>('completed');

  const missedLogs = collectionLogs.filter(log => log.status === 'missed' || log.status === 'skipped');
  const tabRows = [
    { key: 'completed' as const, label: 'Completed', count: completedTrips.length },
    { key: 'missed' as const, label: 'Missed / Skipped', count: missedLogs.length },
    { key: 'pending' as const, label: 'Pending', count: pendingSchedules.length },
  ];

  return (
    <>
      <PageHeading title="Reports" description="Collection reports generated from submitted trip outcomes and schedules" />
      {failed && <Text style={s.muted}>Could not load reports.</Text>}

      <Card title="Collection Status Reports">
        <View style={s.chipRow}>
          {tabRows.map(tab => (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: selectedTab === tab.key }}
              onPress={() => setSelectedTab(tab.key)}
              style={[s.chip, selectedTab === tab.key && s.chipSelected]}
            >
              <Text style={[s.chipText, selectedTab === tab.key && s.chipTextSelected]}>{tab.label} ({tab.count})</Text>
            </Pressable>
          ))}
        </View>

        {selectedTab === 'completed' && (
          loading && completedTrips.length === 0 ? <Text style={s.muted}>Loading completed trips…</Text> :
          completedTrips.length === 0 ? <Text style={s.muted}>No completed collection trips recorded yet.</Text> :
          completedTrips.map((trip, index) => (
            <View key={`trip-${trip.id}`} style={[s.listItem, index === completedTrips.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{trip.routeName} · {trip.areaName}</Text>
                <StatusBadge status="completed" />
              </View>
              <Text style={s.itemBody}>Collector: {trip.collectorName} · Truck {trip.truckNumber}</Text>
              <Text style={s.muted}>
                {formatPhilippinesDateTime(trip.started_at)}
                {trip.ended_at ? ` – ${formatPhilippinesTime(trip.ended_at)}` : ''}
              </Text>
              <Text style={s.itemBody}>
                {trip.collectedCount + trip.missedCount + trip.skippedCount === 0
                  ? 'No stop outcomes submitted for this trip.'
                  : `${trip.collectedCount} collected · ${trip.missedCount} missed · ${trip.skippedCount} skipped`}
              </Text>
            </View>
          ))
        )}

        {selectedTab === 'missed' && (
          loading && missedLogs.length === 0 ? <Text style={s.muted}>Loading missed and skipped collection records…</Text> :
          missedLogs.length === 0 ? <Text style={s.muted}>No missed or skipped collections have been submitted.</Text> :
          missedLogs.map((log, index) => (
            <View key={`missed-${log.id}`} style={[s.listItem, index === missedLogs.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{log.areaName} · {log.residenceAddress || 'Pickup location'}</Text>
                <StatusBadge status={log.status} />
              </View>
              <Text style={s.itemBody}>{log.routeName} · Collector: {log.collectorName}</Text>
              {log.remarks ? <Text style={s.itemBody}>Note: {log.remarks}</Text> : null}
              <Text style={s.muted}>{formatPhilippinesDateTime(log.collected_at)}</Text>
            </View>
          ))
        )}

        {selectedTab === 'pending' && (
          loading && pendingSchedules.length === 0 ? <Text style={s.muted}>Loading pending schedules…</Text> :
          pendingSchedules.length === 0 ? <Text style={s.muted}>No pending collection schedules.</Text> :
          pendingSchedules.map((schedule, index) => (
            <View key={`pending-${schedule.id}`} style={[s.listItem, index === pendingSchedules.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{schedule.routeName} · {schedule.areaName}</Text>
                <Text style={[s.itemTitle, { color: '#946200' }]}>Pending</Text>
              </View>
              <Text style={s.itemBody}>
                {schedule.collection_date} · {formatPhilippinesWallTime(schedule.start_time)}–{formatPhilippinesWallTime(schedule.end_time)} PHT
              </Text>
              <Text style={s.muted}>Collector: {schedule.collectorName ?? 'Not assigned'}</Text>
            </View>
          ))
        )}
      </Card>

    </>
  );
}
