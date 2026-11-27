import { PageHeading } from '../components/PageHeading';
import { Card } from '../components/Card';
import { SummaryRow } from '../components/SummaryRow';
import { completedPercent, statuses, totalCollections } from '../data/dashboard';

export default function ReportsScreen() {
  return <>
    <PageHeading title="Reports" description="Daily collection summary" />
    <Card title="Today">
      <SummaryRow label="Scheduled collections" value={totalCollections} />
      <SummaryRow label="Completed" value={statuses[0].count} />
      <SummaryRow label="Completion rate" value={completedPercent + '%'} />
    </Card>
  </>;
}
