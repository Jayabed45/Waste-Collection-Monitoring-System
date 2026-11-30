import { useWideLayout } from '@/shared/styles/useWideLayout';
import { router, Slot, usePathname, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBanner } from '@/features/notifications/NotificationBanner';
import { NotificationsDrawer } from '../components/NotificationsDrawer';
import { useNotifications } from '../data/useNotifications';
import { styles as s } from '../styles/portal.styles';
import { PortalHeader } from './PortalHeader';
import { PortalNavigation, type PortalTab } from './PortalNavigation';

export function PortalLayout({
  subtitle,
  tabs,
  showLogout = true,
  alertsHref,
  renderNotifications,
}: {
  subtitle: string;
  tabs: readonly PortalTab[];
  showLogout?: boolean;
  alertsHref?: Href;
  renderNotifications?: () => ReactNode;
}) {
  const wide = useWideLayout();
  const pathname = usePathname();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;
  const notifications = useNotifications();

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [pathname]);

  function handleBellPress() {
    setDrawerPath(current => (current === pathname ? null : pathname));
  }

  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="light" />
      <PortalHeader
        subtitle={subtitle}
        unreadCount={notifications.unreadCount}
        onToggleNotifications={handleBellPress}
      />
      <View style={s.surface}>
        <ScrollView ref={scroll} contentContainerStyle={[s.content, wide && s.wideContent]}>
          <Slot />
        </ScrollView>
        <PortalNavigation pathname={pathname} tabs={tabs} showLogout={showLogout} />
      </View>
      <NotificationsDrawer
        visible={drawerOpen}
        items={notifications.items}
        loading={notifications.loading}
        unreadCount={notifications.unreadCount}
        onClose={() => setDrawerPath(null)}
        onMarkRead={notifications.markRead}
        extraContent={renderNotifications ? renderNotifications() : undefined}
        onViewAll={
          alertsHref
            ? () => {
                setDrawerPath(null);
                router.push(alertsHref);
              }
            : undefined
        }
      />
      <NotificationBanner />
    </SafeAreaView>
  );
}
