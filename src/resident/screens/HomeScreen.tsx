import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useAuthSession } from '@/features/auth/AuthSession';
import { AnnouncementsCard } from '@/shared/components/AnnouncementsCard';
import { AppIcon } from '@/shared/components/AppIcon';
import { Card } from '@/shared/components/Card';
import { PageHeading } from '@/shared/components/PageHeading';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { SummaryRow } from '@/shared/components/SummaryRow';
import { useNotifications } from '@/shared/data/useNotifications';
import { formatPhilippinesWallTime, philippinesDateISO } from '@/shared/utils/philippinesTime';
import { green, styles as s } from '@/shared/styles/portal.styles';
import { distanceFromHomeKm, estimateArrivalMinutes, formatDistance, nearestTruckLocation, useResidentData } from '../data/useResidentData';

const quickServices = [
  { label: 'Reports', sub: 'Submit & track issues', href: '/resident/reports', icon: 'Reports' },
  { label: 'History', sub: 'Past pickups', href: '/resident/history', icon: 'Collections' },
  { label: 'Waste Guide', sub: 'Segregation tips', href: '/resident/guide', icon: 'clipboard' },
] as const;

export default function ResidentHomeScreen() {
  const { profile } = useAuthSession();
  const { residence, area, schedules, activeTrips, truckLocations, announcements, loading, failed } =
    useResidentData();
  const { items: notifications, unreadCount } = useNotifications();

  const nextPickup = schedules.find(item =>
    item.status === 'scheduled' && item.isAssigned && item.collection_date >= philippinesDateISO(),
  ) ?? null;
  const latestTruck = nearestTruckLocation(residence, truckLocations);
  const distanceKm = latestTruck ? distanceFromHomeKm(residence, latestTruck) : null;
  const arrivalMinutes = latestTruck ? estimateArrivalMinutes(distanceKm, latestTruck.speed) : null;
  const recentAlerts = notifications.slice(0, 3);

  return (
    <>
      <PageHeading
        title={profile?.full_name ? `Hello, ${profile.full_name}` : 'Resident Home'}
        description={area ? `${area.name} · Waste collection updates` : 'Your neighborhood collection updates'}
      />

      {failed && <Text style={s.muted}>Some resident updates could not be loaded.</Text>}

      <Card title="Next Collection" action="Schedules" onPress={() => router.replace('/resident/schedules')}>
        {loading && !nextPickup && !residence ? (
          <Text style={s.muted}>Loading your next pickup…</Text>
        ) : nextPickup ? (
          <>
            <SummaryRow label="Date" value={nextPickup.collection_date} />
            <SummaryRow
              label="Time window"
              value={`${formatPhilippinesWallTime(nextPickup.start_time)}–${formatPhilippinesWallTime(nextPickup.end_time)} PHT`}
            />
            <SummaryRow label="Route" value={nextPickup.routeName} />
            <SummaryRow label="Assigned collector" value={nextPickup.collectorName ?? 'Name unavailable'} />
            <View style={[s.line, s.lineLast]}>
              <Text style={s.label}>Status</Text>
              <StatusBadge status={nextPickup.status} />
            </View>
          </>
        ) : (
          <Text style={s.muted}>
            {residence
              ? 'No upcoming pickups scheduled for your area yet.'
              : 'No home address linked yet. Set your home location in Profile.'}
          </Text>
        )}
      </Card>

      <Card title="Truck Status" action="Live tracking" onPress={() => router.replace('/resident/track')}>
        <View style={s.row}>
          <View style={s.metricIcon}>
            <AppIcon name="truck" size={24} color={green} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <View style={s.spread}>
              <Text style={s.itemTitle}>
                {activeTrips.length > 0 ? 'Collection truck on route' : 'No truck currently on route'}
              </Text>
              <StatusBadge status={activeTrips.length > 0 ? 'active' : 'inactive'} />
            </View>
            <Text style={s.muted}>
              {latestTruck
                ? `${formatDistance(distanceKm)} · ${arrivalMinutes === null ? 'ETA unavailable' : `about ${arrivalMinutes} min` } · Updated ${new Date(latestTruck.updated_at).toLocaleTimeString()}`
                : 'Check Live Tracking once collection starts in your area.'}
            </Text>
          </View>
        </View>
      </Card>

      <Card title="Resident Services">
        <View style={s.grid}>
          {quickServices.map(item => (
            <Pressable
              key={item.href}
              accessibilityRole="button"
              onPress={() => router.push(item.href)}
              style={({ pressed }) => [
                {
                  flexBasis: '30%',
                  flexGrow: 1,
                  minWidth: 100,
                  padding: 10,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: '#dfe5e6',
                  backgroundColor: '#f8fbf8',
                  gap: 6,
                },
                pressed && s.buttonPressed,
              ]}
            >
              <View style={s.metricIcon}>
                <AppIcon name={item.icon} size={20} color={green} />
              </View>
              <Text style={s.itemTitle}>{item.label}</Text>
              <Text style={s.muted}>{item.sub}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card
        title={`Recent Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`}
      >
        {recentAlerts.length === 0 ? (
          <Text style={s.muted}>No recent notifications.</Text>
        ) : (
          recentAlerts.map((alert, index) => (
            <View key={alert.id} style={[s.listItem, index === recentAlerts.length - 1 && s.lineLast]}>
              <View style={s.spread}>
                <Text style={s.itemTitle}>{alert.title}</Text>
                {!alert.is_read && <StatusBadge status="open" />}
              </View>
              <Text style={s.itemBody}>{alert.message}</Text>
            </View>
          ))
        )}
      </Card>

      <AnnouncementsCard title="Announcements" items={announcements} />
    </>
  );
}
