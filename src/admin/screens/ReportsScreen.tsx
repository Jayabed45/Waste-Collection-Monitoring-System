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
  const { reports, loading, failed, changeReportStatus } = useAdminOperations();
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
      <PageHeading title="Reports" description="Resident complaints and collector field incidents" />
      {failed && <Text style={s.muted}>Could not load reports.</Text>}
      {feedback ? <Text style={s.successText}>{feedback}</Text> : null}

      <Card title={`Submitted Reports (${reports.length})`}>
        {loading && reports.length === 0 ? (
          <Text style={s.muted}>Loading reports…</Text>
        ) : reports.length === 0 ? (
          <Text style={s.muted}>No reports submitted yet.</Text>
        ) : (
          reports.map((report, index) => {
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
          })
        )}
      </Card>
    </>
  );
}
