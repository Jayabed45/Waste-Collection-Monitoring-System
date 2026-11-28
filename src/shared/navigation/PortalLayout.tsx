import { router, Slot, usePathname, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBanner } from '@/features/notifications/NotificationBanner';
import { NotificationsPanel } from '../components/NotificationsPanel';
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
  const pathname = usePathname();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [notificationsPath, setNotificationsPath] = useState<string | null>(null);
  const showNotifications = !alertsHref && notificationsPath === pathname;
  const notifications = useNotifications();

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [pathname]);

  function handleBellPress() {
    if (alertsHref) {
      router.push(alertsHref);
      return;
    }
    setNotificationsPath(current => (current === pathname ? null : pathname));
  }

  return (
    <SafeAreaView style={s.screen}>
      <StatusBar style="light" />
      <PortalHeader
        subtitle={subtitle}
        unreadCount={renderNotifications ? 0 : notifications.unreadCount}
        onToggleNotifications={handleBellPress}
      />
      <View style={s.surface}>
        <ScrollView ref={scroll} contentContainerStyle={s.content}>
          {showNotifications &&
            (renderNotifications ? (
              renderNotifications()
            ) : (
              <NotificationsPanel
                items={notifications.items}
                loading={notifications.loading}
                onMarkRead={notifications.markRead}
              />
            ))}
          <Slot />
        </ScrollView>
        <PortalNavigation pathname={pathname} tabs={tabs} showLogout={showLogout} />
      </View>
      <NotificationBanner />
    </SafeAreaView>
  );
}
