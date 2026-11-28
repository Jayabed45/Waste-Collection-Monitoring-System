import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';

import { StatusBadge } from '@/shared/components/StatusBadge';
import { AdminIcon } from '../components/AdminIcon';
import { Card } from '../components/Card';
import { CollectionStatusChart } from '../components/CollectionStatusChart';
import { PageHeading } from '../components/PageHeading';
import { TrackingPreview } from '../components/TrackingPreview';
import { useAdminOperations } from '../data/useAdminOperations';
import { useDashboardTotals } from '../data/useDashboardTotals';
import { adminTabs } from '../navigation/adminTabs';
import { styles as s } from '../styles/admin.styles';

const metrics = [
  { name: 'Today’s Collections', icon: 'Collections', key: 'today' },
  { name: 'Total Residents', icon: 'Residents', key: 'residents' },
  { name: 'Total Routes', icon: 'Routes', key: 'routes' },
  { name: 'Active Collections', icon: 'clipboard', key: 'active' },
] as const;

export default function DashboardScreen() {
  const { totals, failed } = useDashboardTotals();
  const { todayProgress, liveTrucks, schedules } = useAdminOperations();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const legacyTab = adminTabs.find(tab => tab.label === section);
  if (legacyTab && legacyTab.label !== 'Dashboard') return <Redirect href={legacyTab.href} />;

  const upcoming = schedules.filter(item => item.status === 'scheduled').slice(0, 4);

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
              <Text style={s.metricValue}>{totals?.[item.key].toLocaleString() ?? '—'}</Text>
            </View>
          </View>
        ))}
      </View>
      {failed && <Text style={s.muted}>Dashboard totals could not be loaded.</Text>}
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
          markers={liveTrucks.map(t => ({
            id: t.truck_id,
            latitude: t.latitude,
            longitude: t.longitude,
            title: `${t.truckNumber} (${t.plateNumber})`,
            subtitle: `Updated ${new Date(t.updated_at).toLocaleTimeString()}`,
            kind: 'truck' as const,
          }))}
          message={
            liveTrucks.length > 0
              ? `${liveTrucks.length} active truck${liveTrucks.length === 1 ? '' : 's'} reporting live GPS.`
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
              <StatusBadge status={item.waste_type} />
            </View>
          ))
        )}
      </Card>
    </>
  );
}
