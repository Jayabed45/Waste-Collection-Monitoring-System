import { PageHeading } from '../components/PageHeading';
import { Card } from '../components/Card';
import { SummaryRow } from '../components/SummaryRow';
import { statuses } from '../data/dashboard';

export default function CollectionsScreen() {
  return <>
    <PageHeading title="Collections" description="Today’s collection progress" />
    <Card title="Today">
      {statuses.map(status => <SummaryRow key={status.label} label={status.label} value={status.count} />)}
    </Card>
  </>;
}
