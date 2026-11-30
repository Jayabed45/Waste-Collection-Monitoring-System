import { Text, View } from 'react-native';

import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { TrackingPreview } from '@/shared/components/TrackingPreview';
import { buildTrackingRoutePath } from '@/shared/utils/residenceFilters';
import { styles as s } from '@/shared/styles/portal.styles';
import { distanceFromHomeKm, estimateArrivalMinutes, formatDistance, nearestTruckLocation, useResidentData } from '../data/useResidentData';

export default function ResidentTrackingScreen() {
  const { residence, area, routes, activeTrips, truckLocations, loading, failed } = useResidentData();

  const nearestTruck = nearestTruckLocation(residence, truckLocations);
  const distanceKm = nearestTruck ? distanceFromHomeKm(residence, nearestTruck) : null;
  const arrivalMinutes = nearestTruck ? estimateArrivalMinutes(distanceKm, nearestTruck.speed) : null;
  const routePath = buildTrackingRoutePath(
    nearestTruck ? [nearestTruck] : [],
    residence ? [residence] : [],
  );

  return (
    <>
      <PageHeading title="Live Tracking" description="Truck location, distance from home, and route status" />

      {failed && <Text style={s.muted}>Tracking details could not be loaded.</Text>}

      <Card title="Route Map">
        <TrackingPreview
          path={routePath}
          markers={[
            ...truckLocations.map(loc => ({
              id: `truck-${loc.truck_id}`,
              latitude: loc.latitude,
              longitude: loc.longitude,
              title: 'Collection Truck',
              subtitle: `Updated ${new Date(loc.updated_at).toLocaleTimeString()}`,
              kind: 'truck' as const,
            })),
            ...(residence
              ? [
                  {
                    id: `home-${residence.id}`,
                    latitude: residence.latitude,
                    longitude: residence.longitude,
                    title: 'Your Home',
                    subtitle: residence.address,
                    kind: 'home' as const,
                  },
                ]
              : []),
          ]}
          message={
            nearestTruck
              ? `Truck ${formatDistance(distanceKm)} · ${arrivalMinutes === null ? 'ETA unavailable' : `about ${arrivalMinutes} min away`}`
              : activeTrips.length > 0
                ? 'Collection trip is active; awaiting latest GPS signal.'
                : 'No active trucks in your area right now.'
          }
        />
      </Card>

      <Card title="Collection Status & Distance">
        {loading && truckLocations.length === 0 ? (
          <Text style={s.muted}>Checking active collection trucks…</Text>
        ) : nearestTruck ? (
          <>
            <View style={s.line}>
              <Text style={s.label}>Collection status</Text>
              <StatusBadge status="active" />
            </View>
            <SummaryRow label="Distance from home" value={formatDistance(distanceKm)} />
            <SummaryRow label="Estimated arrival" value={arrivalMinutes === null ? 'Unavailable' : `About ${arrivalMinutes} min`} />
            <SummaryRow
              label="Truck location"
              value={`${nearestTruck.latitude.toFixed(5)}, ${nearestTruck.longitude.toFixed(5)}`}
            />
            <SummaryRow
              label="Speed"
              value={nearestTruck.speed !== null ? `${(nearestTruck.speed * 3.6).toFixed(1)} km/h` : '—'}
            />
            <SummaryRow label="Last updated" value={new Date(nearestTruck.updated_at).toLocaleTimeString()} last />
          </>
        ) : (
          <>
            <View style={s.line}>
              <Text style={s.label}>Collection status</Text>
              <StatusBadge status={activeTrips.length > 0 ? 'active' : 'inactive'} />
            </View>
            <SummaryRow label="Distance from home" value={residence ? 'No active truck' : 'No home location set'} last />
          </>
        )}
      </Card>

      <Card title={area ? `Routes in ${area.name}` : 'Area Routes'}>
        {routes.length === 0 ? (
          <Text style={s.muted}>No active routes listed for your service area.</Text>
        ) : (
          routes.map((route, index) => (
            <View key={route.id} style={[s.line, index === routes.length - 1 && s.lineLast]}>
              <Text style={s.label}>{route.route_name}</Text>
              <StatusBadge status={route.is_active ? 'active' : 'inactive'} />
            </View>
          ))
        )}
      </Card>
    </>
  );
}
