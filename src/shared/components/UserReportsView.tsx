import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { Card } from './Card';
import { PageHeading } from './PageHeading';
import { ReportSubmissionCard } from './ReportSubmissionCard';
import { StatusBadge } from './StatusBadge';
import { useUserReports } from '../data/useUserReports';
import { styles as s } from '../styles/portal.styles';

export function UserReportsView({
  description,
  formTitle,
  categories,
  placeholder,
}: {
  description: string;
  formTitle: string;
  categories: readonly string[];
  placeholder: string;
}) {
  const { reports, loading, failed, submitting, submitReport } = useUserReports();

  return (
    <>
      <PageHeading title="Reports" description={description} />

      <ReportSubmissionCard
        title={formTitle}
        categories={categories}
        placeholder={placeholder}
        submitting={submitting}
        onSubmit={submitReport}
      />

      {failed && <Text style={s.muted}>Could not load your submitted reports.</Text>}

      <Card title="My Submitted Reports">
        {loading && reports.length === 0 ? (
          <Text style={s.muted}>Loading reports…</Text>
        ) : reports.length === 0 ? (
          <Text style={s.muted}>No reports submitted yet.</Text>
        ) : (
          reports.map((report, index) => (
            <View key={report.id} style={[s.listItem, index === reports.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{report.category}</Text>
                <StatusBadge status={report.status} />
              </View>
              <Text style={s.itemBody}>{report.description}</Text>
              {report.image_url ? (
                <Image
                  source={{ uri: report.image_url }}
                  style={{ width: '100%', height: 120, borderRadius: 8, backgroundColor: '#edf0ed' }}
                  contentFit="cover"
                />
              ) : null}
              <Text style={s.muted}>{new Date(report.created_at).toLocaleDateString()}</Text>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
