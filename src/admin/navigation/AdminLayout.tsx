import { PortalLayout } from '@/shared/navigation/PortalLayout';
import type { IconName } from '@/shared/components/AppIcon';
import type { PortalTab } from '@/shared/navigation/PortalNavigation';
import { PushTestPanel } from '@/features/notifications/test/PushTestPanel';
import { adminTabs } from './adminTabs';

/** Map each tab label to a valid AppIcon name. */
const TAB_ICONS: Record<typeof adminTabs[number]['label'], IconName> = {
  Dashboard:   'Dashboard',
  Collections: 'Collections',
  Manage:      'clipboard',
  Residents:   'Residents',
  Reports:     'Reports',
};

const tabs: readonly PortalTab[] = adminTabs.map(tab => ({
  label: tab.label,
  href: tab.href,
  icon: TAB_ICONS[tab.label],
}));

export default function AdminLayout() {
  return (
    <PortalLayout
      subtitle="Monitoring System"
      tabs={tabs}
      renderNotifications={() => <PushTestPanel />}
    />
  );
}
