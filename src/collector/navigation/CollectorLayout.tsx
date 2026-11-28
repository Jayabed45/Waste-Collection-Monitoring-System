import { PortalLayout } from '@/shared/navigation/PortalLayout';
import { collectorTabs } from './collectorTabs';

export default function CollectorLayout() {
  return (
    <PortalLayout
      subtitle="Collector Portal"
      tabs={collectorTabs}
      showLogout={false}
      alertsHref="/collector/alerts"
    />
  );
}
