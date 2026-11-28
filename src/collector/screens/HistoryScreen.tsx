import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { styles as base } from '@/shared/styles/portal.styles';
import { useCollectorData } from '../data/useCollectorData';
import { styles as c } from '../styles/collector.styles';

const sections = [
  { key: 'trips', label: 'Completed Trips' },
  { key: 'logs', label: 'Collection Logs' },
  { key: 'assignments', label: 'Past Tasks' },
] as const;

export default function CollectorHistoryScreen() {
  const { assignments, trips, logs, loading, failed } = useCollectorData();
  const [section, setSection] = useState<(typeof sections)[number]['key']>('trips');

  const pastTrips = trips.filter(trip => trip.status === 'completed' || trip.status === 'cancelled');
  const previousAssignments = assignments.filter(
    item => item.schedule?.status === 'completed' || item.schedule?.status === 'cancelled',
  );
  const collectedCount = logs.filter(log => log.status === 'collected').length;
  const successRate = logs.length > 0 ? Math.round((collectedCount / logs.length) * 100) : 0;

  return (
    <>
      <PageHeading title="History" description="Completed trips, collection logs, and past assignments" />

      <View style={c.statRow}>
        <View style={c.statBox}>
          <Text style={c.statValue}>{pastTrips.length}</Text>
          <Text style={c.statLabel}>Trips Done</Text>
        </View>
        <View style={c.statBox}>
          <Text style={c.statValue}>{logs.length}</Text>
          <Text style={c.statLabel}>Stops Logged</Text>
        </View>
        <View style={c.statBox}>
          <Text style={c.statValue}>{successRate}%</Text>
          <Text style={c.statLabel}>Collected Rate</Text>
        </View>
      </View>

      <View style={c.segmented}>
        {sections.map(option => {
          const selected = section === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              onPress={() => setSection(option.key)}
              style={[c.segmentItem, selected && c.segmentActive]}
            >
              <Text style={[c.segmentText, selected && c.segmentTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {failed && <Text style={base.muted}>History data could not be loaded.</Text>}

      {section === 'trips' && (
        <Card title="Completed Trips">
          {loading && pastTrips.length === 0 ? (
            <Text style={base.muted}>Loading trip history…</Text>
          ) : pastTrips.length === 0 ? (
            <Text style={base.muted}>No completed trips recorded yet.</Text>
          ) : (
            pastTrips.map((trip, index) => (
              <View key={trip.id} style={[base.listItem, index === pastTrips.length - 1 && base.lineLast]}>
                <View style={base.spread}>
                  <Text style={base.itemTitle}>{new Date(trip.started_at).toLocaleDateString()}</Text>
                  <StatusBadge status={trip.status} />
                </View>
                <SummaryRow label="Started" value={new Date(trip.started_at).toLocaleTimeString()} />
                <SummaryRow
                  label="Ended"
                  value={trip.ended_at ? new Date(trip.ended_at).toLocaleTimeString() : '—'}
                  last
                />
              </View>
            ))
          )}
        </Card>
      )}

      {section === 'logs' && (
        <Card title="Collection Logs">
          {logs.length === 0 ? (
            <Text style={base.muted}>No collection logs recorded yet.</Text>
          ) : (
            logs.map((log, index) => (
              <View key={log.id} style={[base.listItem, index === logs.length - 1 && base.lineLast]}>
                <View style={base.spread}>
                  <Text style={base.itemTitle}>{new Date(log.collected_at).toLocaleString()}</Text>
                  <StatusBadge status={log.status} />
                </View>
                {log.remarks ? <Text style={base.itemBody}>{log.remarks}</Text> : null}
              </View>
            ))
          )}
        </Card>
      )}

      {section === 'assignments' && (
        <Card title="Previous Assignments">
          {previousAssignments.length === 0 ? (
            <Text style={base.muted}>No previous assignments yet.</Text>
          ) : (
            previousAssignments.map((item, index) => (
              <View
                key={item.id}
                style={[base.listItem, index === previousAssignments.length - 1 && base.lineLast]}
              >
                <View style={base.spread}>
                  <Text style={base.itemTitle}>{item.route?.route_name ?? 'Route'}</Text>
                  <StatusBadge status={item.schedule?.status ?? 'completed'} />
                </View>
                <Text style={base.itemBody}>
                  {[item.area?.name, item.schedule?.collection_date, item.schedule?.waste_type]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            ))
          )}
        </Card>
      )}
    </>
  );
}
