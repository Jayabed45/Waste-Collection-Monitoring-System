import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Database } from '@/backend/database.types';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { Card } from '../components/Card';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { styles as s } from '../styles/admin.styles';

type ReportStatus = Database['public']['Enums']['report_status'];

export default function ReportsScreen() {
  const { reports, collectionLogs, completedTrips, loading, failed, changeReportStatus } = useAdminOperations();
  const submittedCount = reports.length + collectionLogs.length;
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

  return (
    <>
      <PageHeading title="Reports" description="Resident reports and submitted collection results" />
      {failed && <Text style={s.muted}>Could not load reports.</Text>}
      {feedback ? <Text style={s.successText}>{feedback}</Text> : null}

      <Card title={`Completed Collection Trips (${completedTrips.length})`}>
        {loading && completedTrips.length === 0 ? (
          <Text style={s.muted}>Loading completed collection trips…</Text>
        ) : completedTrips.length === 0 ? (
          <Text style={s.muted}>No completed collection trips recorded yet.</Text>
        ) : (
          completedTrips.map((trip, index) => (
            <View key={`trip-${trip.id}`} style={[s.listItem, index === completedTrips.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{trip.routeName} · {trip.areaName}</Text>
                <StatusBadge status="completed" />
              </View>
              <Text style={s.itemBody}>Collector: {trip.collectorName} · Truck {trip.truckNumber}</Text>
              <Text style={s.muted}>
                {new Date(trip.started_at).toLocaleString()}
                {trip.ended_at ? ` – ${new Date(trip.ended_at).toLocaleTimeString()}` : ''}
              </Text>
              <Text style={s.itemBody}>
                {trip.collectedCount + trip.missedCount + trip.skippedCount === 0
                  ? 'No stop outcomes submitted for this trip.'
                  : `${trip.collectedCount} collected · ${trip.missedCount} missed · ${trip.skippedCount} skipped`}
              </Text>
            </View>
          ))
        )}
      </Card>

      <Card title={`Submitted Reports (${submittedCount})`}>
        {loading && submittedCount === 0 ? (
          <Text style={s.muted}>Loading reports…</Text>
        ) : submittedCount === 0 ? (
          <Text style={s.muted}>No reports submitted yet.</Text>
        ) : (
          <>
            {reports.map((report, index) => {
              const busy = busyId === report.id;
              return (
                <View key={report.id} style={[s.listItem, index === reports.length - 1 && collectionLogs.length === 0 && s.lineLast]}>
                  <View style={s.spread}>
                    <Text style={s.itemTitle}>
                      {report.category} · {report.reporterName}
                      {report.reporterRole ? ` (${report.reporterRole})` : ''}
                    </Text>
                    <StatusBadge status={report.status} />
                  </View>
                  <Text style={s.itemBody}>{report.description}</Text>
                  <Text style={s.muted}>{new Date(report.created_at).toLocaleString()}</Text>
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
            {collectionLogs.map((log, index) => (
              <View key={`collection-${log.id}`} style={[s.listItem, index === collectionLogs.length - 1 && s.lineLast]}>
                <View style={s.spread}>
                  <Text style={s.itemTitle}>Collection · {log.areaName}</Text>
                  <StatusBadge status={log.status} />
                </View>
                <Text style={s.itemBody}>
                  {log.residenceAddress || 'Pickup location'} · {log.routeName} · {log.collectorName}
                </Text>
                {log.remarks ? <Text style={s.itemBody}>{log.remarks}</Text> : null}
                <Text style={s.muted}>{new Date(log.collected_at).toLocaleString()}</Text>
              </View>
            ))}
          </>
        )}
      </Card>
    </>
  );
}
