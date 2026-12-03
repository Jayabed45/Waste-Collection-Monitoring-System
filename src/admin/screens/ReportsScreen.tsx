import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Database } from '@/backend/database.types';
import { formatPhilippinesDateTime, formatPhilippinesTime, formatPhilippinesWallTime } from '@/shared/utils/philippinesTime';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { styles as s } from '../styles/admin.styles';

type ReportStatus = Database['public']['Enums']['report_status'];
type CollectionReportTab = 'completed' | 'missed' | 'pending';

export default function ReportsScreen() {
  const { reports, collectionLogs, completedTrips, pendingSchedules, loading, failed, changeReportStatus } = useAdminOperations();
  const [selectedTab, setSelectedTab] = useState<CollectionReportTab>('completed');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  async function handleStatus(reportId: string, status: ReportStatus) {
    setBusyId(reportId);
    setFeedback('');
    try {
      await changeReportStatus(reportId, status);
      setFeedback(`Report marked ${status}.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Could not update report.');
    } finally {
      setBusyId(null);
    }
  }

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
      {feedback ? <Text style={s.successText}>{feedback}</Text> : null}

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

      <Card title={`Resident Reports (${reports.length})`}>
        {loading && reports.length === 0 ? (
          <Text style={s.muted}>Loading resident reports…</Text>
        ) : reports.length === 0 ? (
          <Text style={s.muted}>No resident reports submitted.</Text>
        ) : reports.map((report, index) => {
          const busy = busyId === report.id;
          return (
            <View key={report.id} style={[s.listItem, index === reports.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>
                  {report.category} · {report.reporterName}
                  {report.reporterRole ? ` (${report.reporterRole})` : ''}
                </Text>
                <StatusBadge status={report.status} />
              </View>
              <Text style={s.itemBody}>{report.description}</Text>
              <Text style={s.muted}>{formatPhilippinesDateTime(report.created_at)}</Text>
              {report.status !== 'resolved' && report.status !== 'closed' && (
                <View style={s.chipRow}>
                  {report.status === 'open' && (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => handleStatus(report.id, 'reviewing')}
                      style={({ pressed }) => [s.secondaryButton, (pressed || busy) && s.buttonPressed]}
                    >
                      <Text style={s.secondaryButtonText}>Mark Reviewing</Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => handleStatus(report.id, 'resolved')}
                    style={({ pressed }) => [s.primaryButton, (pressed || busy) && s.buttonPressed]}
                  >
                    <Text style={s.primaryButtonText}>Resolve</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </Card>
    </>
  );
}
