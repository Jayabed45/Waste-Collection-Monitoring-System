import { Text, View } from 'react-native';

import { StatusBadge } from '@/shared/components/StatusBadge';
import { buildTrackingRoutePath, isPinnedResidentLocation } from '@/shared/utils/residenceFilters';
import { Card } from '../components/Card';
import { PageHeading } from '../components/PageHeading';
import { TrackingPreview } from '../components/TrackingPreview';
import { useAdminOperations } from '../data/useAdminOperations';
import { styles as s } from '../styles/admin.styles';

export default function RoutesScreen() {
  const { liveTrucks, schedules, residences, loading, failed } = useAdminOperations();
  const pinnedResidences = residences.filter(isPinnedResidentLocation);
  const routePath = buildTrackingRoutePath(liveTrucks, pinnedResidences);
  const trackingMarkers = [
    ...liveTrucks.map(t => ({
      id: t.truck_id,
      latitude: t.latitude,
      longitude: t.longitude,
      title: `${t.truckNumber} (${t.plateNumber})`,
      subtitle: `Updated ${new Date(t.updated_at).toLocaleTimeString()}`,
      kind: 'truck' as const,
    })),
    ...pinnedResidences.map(r => ({
      id: r.id,
      latitude: r.latitude,
      longitude: r.longitude,
      title: `${r.residentName} — ${r.address}`,
      kind: 'home' as const,
    })),
  ];

  return (
    <>
      <PageHeading title="Routes" description="Collection routes and upcoming schedules" />
      {failed && <Text style={s.muted}>Route and schedule data could not be loaded.</Text>}
      <Card title="Collection Tracking">
        <TrackingPreview
          path={routePath}
          markers={trackingMarkers}
          message={
            liveTrucks.length > 0
              ? `${liveTrucks.length} truck${liveTrucks.length === 1 ? '' : 's'} active across service routes.`
              : pinnedResidences.length > 0
                ? `No active trucks reporting live GPS · ${pinnedResidences.length} pinned ${pinnedResidences.length === 1 ? 'residence' : 'residences'} shown.`
                : 'No tracking data available.'
          }
        />
      </Card>
      <Card title="Upcoming Schedule">
        {loading && schedules.length === 0 ? (
          <Text style={s.muted}>Loading schedules…</Text>
        ) : schedules.length === 0 ? (
          <Text style={s.muted}>No schedule available.</Text>
        ) : (
          schedules.map((item, index) => (
            <View key={item.id} style={[s.listItem, index === schedules.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>
                  {item.routeName} · {item.areaName}
                </Text>
                <StatusBadge status={item.status} />
              </View>
              <Text style={s.itemBody}>
                {item.collection_date} · {item.start_time.slice(0, 5)}–{item.end_time.slice(0, 5)}
              </Text>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
