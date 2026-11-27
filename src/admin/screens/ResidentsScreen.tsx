import { PageHeading } from '../components/PageHeading';
import { Card } from '../components/Card';
import { SummaryRow } from '../components/SummaryRow';
import { routes } from '../data/dashboard';

export default function ResidentsScreen() {
  return <>
    <PageHeading title="Residents" description="Registered residents by barangay" />
    <Card title="Barangays">
      {routes.map(route => <SummaryRow key={route.area} label={route.area} value={route.residents} />)}
    </Card>
  </>;
}
