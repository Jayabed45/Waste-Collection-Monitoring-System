import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { StatusBadge } from '@/shared/components/StatusBadge';
import { buildTrackingRoutePath, isPinnedResidentLocation } from '@/shared/utils/residenceFilters';
import { AdminIcon } from '../components/AdminIcon';
import { Card } from '../components/Card';
import { CollectionStatusChart } from '../components/CollectionStatusChart';
import { PageHeading } from '../components/PageHeading';
import { TrackingPreview } from '../components/TrackingPreview';
import { useAdminOperations } from '../data/useAdminOperations';
import { adminTabs } from '../navigation/adminTabs';
import { styles as s } from '../styles/admin.styles';

const metrics = [
  { name: 'Pending Collections', icon: 'clipboard', key: 'pending' },
  { name: 'Completed Collections', icon: 'Collections', key: 'completed' },
  { name: 'Missed / Skipped', icon: 'Reports', key: 'missedSkipped' },
  { name: 'Total Residents', icon: 'Residents', key: 'residents' },
] as const;

export default function DashboardScreen() {
  const {
    todayProgress,
    collectionLogs,
    completedTrips,
    pendingSchedules,
    liveTrucks,
    schedules,
    residences,
    profiles,
    loading,
    failed,
  } = useAdminOperations();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const legacyTab = adminTabs.find(tab => tab.label === section);
  if (legacyTab && legacyTab.label !== 'Dashboard') return <Redirect href={legacyTab.href} />;

  const upcoming = schedules.filter(item => item.status === 'scheduled').slice(0, 4);
  const missedSkipped = collectionLogs.filter(log =>
    log.status === 'missed' || log.status === 'skipped',
  ).length;
  const reportTotals = {
    pending: pendingSchedules.length,
    completed: completedTrips.length,
    missedSkipped,
    residents: profiles.filter(profile => profile.role === 'resident').length,
  };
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
      <PageHeading title="Admin Dashboard" description="System overview and collection monitoring" />
      <View style={s.grid}>
        {metrics.map(item => (
          <View key={item.name} accessible style={s.metric}>
            {item.icon !== 'clipboard' && (
              <Image
                accessible={false}
                source={require('@/assets/images/admin/metric-curve.svg')}
                contentFit="fill"
                style={[s.metricCurve, item.icon === 'Collections' ? s.metricCurveTop : s.metricCurveBottom]}
              />
            )}
            <View style={s.metricIcon}>
              <AdminIcon name={item.icon} size={22} color="#16822e" />
            </View>
            <View style={s.metricBody}>
              <Text style={s.metricLabel}>{item.name}</Text>
              <Text style={s.metricValue}>
                {loading || failed
                  ? '—'
                  : item.key === 'residents'
                  ? reportTotals.residents.toLocaleString()
                  : reportTotals[item.key].toLocaleString()}
              </Text>
            </View>
          </View>
        ))}
      </View>
      {failed && <Text style={s.muted}>Dashboard collection data could not be loaded. Check the admin database connection and read permissions.</Text>}
      <Card
        title="Collection Status (Today)"
        action="See details"
        onPress={() => router.replace('/admin/collections')}
      >
        <CollectionStatusChart progress={todayProgress} />
      </Card>
      <Card
        title="Live Collection Tracking"
        action="View routes"
        onPress={() => router.replace('/admin/routes')}
      >
        <TrackingPreview
          path={routePath}
          markers={trackingMarkers}
          message={
            liveTrucks.length > 0
              ? `${liveTrucks.length} active truck${liveTrucks.length === 1 ? '' : 's'} reporting live GPS.`
              : pinnedResidences.length > 0
                ? `No active trucks reporting live GPS · ${pinnedResidences.length} pinned ${pinnedResidences.length === 1 ? 'residence' : 'residences'} shown.`
                : 'No tracking data available.'
          }
        />
      </Card>
      <Card title="Upcoming Schedule" action="See all" onPress={() => router.replace('/admin/routes')}>
        {upcoming.length === 0 ? (
          <Text style={s.muted}>No schedule available.</Text>
        ) : (
          upcoming.map((item, index) => (
            <View key={item.id} style={[s.line, index === upcoming.length - 1 && s.lineLast]}>
              <Text style={s.label}>
                {item.routeName} · {item.collection_date} ({item.start_time.slice(0, 5)})
              </Text>
              <StatusBadge status={item.status} />
            </View>
          ))
        )}
      </Card>
    </>
  );
}
