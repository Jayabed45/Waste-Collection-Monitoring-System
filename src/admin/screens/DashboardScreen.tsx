import { Image } from 'expo-image';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { PageHeading } from '../components/PageHeading';
import { Card } from '../components/Card';
import { AdminIcon } from '../components/AdminIcon';
import { RouteMap } from '../components/RouteMap';
import { Schedule } from '../components/Schedule';
import { activeRoutes, completedPercent, residents, routes, statuses } from '../data/dashboard';
import { adminTabs } from '../navigation/adminTabs';
import { styles as s } from '../styles/admin.styles';

const metrics = [
  { name: 'Today’s Collections', value: statuses[0].count, icon: 'Collections', badge: completedPercent + '%' },
  { name: 'Total Residents', value: residents.toLocaleString('en-US'), icon: 'Residents' },
  { name: 'Total Routes', value: routes.length, icon: 'Routes' },
  { name: 'Active Collections', value: activeRoutes.length, icon: 'clipboard', badge: activeRoutes.length ? 'In Progress' : undefined },
] as const;

export default function DashboardScreen() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const legacyTab = adminTabs.find(tab => tab.label === section);
  if (legacyTab && legacyTab.label !== 'Dashboard') return <Redirect href={legacyTab.href} />;
  return <>
    <PageHeading title="Admin Dashboard" description="System overview and collection monitoring" />
    <View style={s.grid}>
      {metrics.map(item => (
        <View key={item.name} accessible style={s.metric}>
          {item.icon !== 'clipboard' && (
            <Image accessible={false} source={require('@/assets/images/admin/metric-curve.svg')}
              contentFit="fill" style={[s.metricCurve, item.icon === 'Collections' ? s.metricCurveTop : s.metricCurveBottom]} />
          )}
          <View style={s.metricIcon}><AdminIcon name={item.icon} size={22} color="#16822e" /></View>
          <View style={s.metricBody}>
            <Text style={s.metricLabel}>{item.name}</Text>
            <View style={s.metricValues}>
              <Text style={s.metricValue}>{item.value}</Text>
              {'badge' in item && item.badge && (
                <View style={s.metricBadge}>
                  {item.icon === 'Collections' && <View style={s.metricStatusDot} />}
                  <Text style={s.metricBadgeText}>{item.badge}</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      ))}
    </View>
    <Card title="Collection Status (Today)" action="See details" onPress={() => router.replace('/admin/collections')}>
      <View style={s.row}>
        <View style={s.chart}><Image source={require('@/assets/images/admin/status.svg')} style={s.ring} />
          <Text style={s.number}>{completedPercent}%</Text><Text style={s.muted}>Completed</Text>
        </View>
        <View style={s.legend}>{statuses.map(item => <View key={item.label} style={s.row}>
          <View style={[s.dot, { backgroundColor: item.color }]} /><Text style={s.label}>{item.label}</Text><Text>{item.count}</Text>
        </View>)}</View>
      </View>
    </Card>
    <Card title="Live Collection Tracking" action="View map" onPress={() => router.replace('/admin/routes')}><RouteMap /></Card>
    <Card title="Upcoming Schedule" action="See all" onPress={() => router.replace('/admin/routes')}><Schedule /></Card>
  </>;
}
