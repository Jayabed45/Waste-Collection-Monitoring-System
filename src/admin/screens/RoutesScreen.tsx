import { Text } from 'react-native';
import { PageHeading } from '../components/PageHeading';
import { Card } from '../components/Card';
import { RouteMap } from '../components/RouteMap';
import { Schedule } from '../components/Schedule';
import { activeRoutes } from '../data/dashboard';
import { styles as s } from '../styles/admin.styles';

export default function RoutesScreen() {
  return <>
    <PageHeading title="Routes" description="Collection routes and upcoming stops" />
    <Card title="Collection tracking">
      <RouteMap />
      <Text style={s.muted}>Sample route · {activeRoutes.length} active crews</Text>
    </Card>
    <Card title="Upcoming schedule"><Schedule all /></Card>
  </>;
}
