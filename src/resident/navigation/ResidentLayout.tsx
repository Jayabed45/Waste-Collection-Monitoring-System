import { PortalLayout } from '@/shared/navigation/PortalLayout';
import { ResidentPushRegistration } from '@/features/notifications/ResidentPushRegistration';
import { residentTabs } from './residentTabs';

export default function ResidentLayout() {
  return <>
    <ResidentPushRegistration />
    <PortalLayout
      subtitle="Resident Portal"
      tabs={residentTabs}
      showLogout={false}
      alertsHref="/resident/alerts"
    />
  </>;
}
