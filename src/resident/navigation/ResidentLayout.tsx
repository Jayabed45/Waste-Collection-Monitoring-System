import { PortalLayout } from '@/shared/navigation/PortalLayout';
import { residentTabs } from './residentTabs';

export default function ResidentLayout() {
  return (
    <PortalLayout
      subtitle="Resident Portal"
      tabs={residentTabs}
      showLogout={false}
      alertsHref="/resident/alerts"
    />
  );
}
