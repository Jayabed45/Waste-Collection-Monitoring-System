import { Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { styles as s } from '@/shared/styles/portal.styles';
import { useResidentData } from '../data/useResidentData';

export default function ResidentHistoryScreen() {
  const { collectionLogs, schedules, loading, failed } = useResidentData();

  const pastSchedules = schedules.filter(item => item.status === 'completed' || item.status === 'cancelled');

  return (
    <>
      <PageHeading title="Collection History" description="Previous pickup activities for your household and area" />

      {failed && <Text style={s.muted}>History records could not be loaded.</Text>}

      <Card title="Household Pickup Logs">
        {loading && collectionLogs.length === 0 ? (
          <Text style={s.muted}>Loading collection history…</Text>
        ) : collectionLogs.length === 0 ? (
          <Text style={s.muted}>No household pickup logs recorded yet.</Text>
        ) : (
          collectionLogs.map((log, index) => (
            <View key={log.id} style={[s.listItem, index === collectionLogs.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{new Date(log.collected_at).toLocaleString()}</Text>
                <StatusBadge status={log.status} />
              </View>
              {log.remarks ? <Text style={s.itemBody}>{log.remarks}</Text> : null}
            </View>
          ))
        )}
      </Card>

      <Card title="Past Area Schedules">
        {pastSchedules.length === 0 ? (
          <Text style={s.muted}>No completed area schedules recorded yet.</Text>
        ) : (
          pastSchedules.map((item, index) => (
            <View key={item.id} style={[s.listItem, index === pastSchedules.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{item.waste_type} · {item.routeName}</Text>
                <StatusBadge status={item.status} />
              </View>
              <SummaryRow label="Date" value={item.collection_date} last />
            </View>
          ))
        )}
      </Card>
    </>
  );
}
