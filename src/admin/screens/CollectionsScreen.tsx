import { Text, View } from 'react-native';

import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { Card } from '../components/Card';
import { CollectionStatusChart } from '../components/CollectionStatusChart';
import { PageHeading } from '../components/PageHeading';
import { useAdminOperations } from '../data/useAdminOperations';
import { styles as s } from '../styles/admin.styles';

export default function CollectionsScreen() {
  const { todayProgress, liveTrucks, collectionLogs, loading, failed } = useAdminOperations();

  return (
    <>
      <PageHeading title="Collections" description="Today’s collection progress and active trucks" />
      {failed && <Text style={s.muted}>Collection progress could not be loaded.</Text>}
      <Card title="Today">
        <CollectionStatusChart progress={todayProgress} />
      </Card>
      <Card title={`Recent Submitted Stop Reports (${collectionLogs.length})`}>
        {loading && collectionLogs.length === 0 ? (
          <Text style={s.muted}>Loading submitted stop reports…</Text>
        ) : collectionLogs.length === 0 ? (
          <Text style={s.muted}>No submitted stop reports yet. Collector-submitted collected, missed, and skipped outcomes appear here.</Text>
        ) : (
          collectionLogs.map((log, index) => (
            <View key={log.id} style={[s.listItem, index === collectionLogs.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{log.residenceAddress ?? 'Removed resident location'}</Text>
                <StatusBadge status={log.status} />
              </View>
              <SummaryRow label="Submitted" value={new Date(log.collected_at).toLocaleString()} last />
            </View>
          ))
        )}
      </Card>
      <Card title="Active Truck Telemetry">
        {loading && liveTrucks.length === 0 ? (
          <Text style={s.muted}>Loading live trucks…</Text>
        ) : liveTrucks.length === 0 ? (
          <Text style={s.muted}>No active trucks reporting right now.</Text>
        ) : (
          liveTrucks.map((truck, index) => (
            <View key={truck.truck_id} style={[s.listItem, index === liveTrucks.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>
                  Truck {truck.truckNumber} ({truck.plateNumber})
                </Text>
                <StatusBadge status="active" />
              </View>
              <SummaryRow
                label="Coordinates"
                value={`${truck.latitude.toFixed(4)}, ${truck.longitude.toFixed(4)}`}
              />
              <SummaryRow label="Updated" value={new Date(truck.updated_at).toLocaleTimeString()} last />
            </View>
          ))
        )}
      </Card>
    </>
  );
}
