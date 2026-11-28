import { useState } from 'react';
import { Link, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuthSession } from '@/features/auth/AuthSession';
import { AppIcon, type IconName } from '../components/AppIcon';
import { green, styles as s } from '../styles/portal.styles';

export type PortalTab = {
  readonly label: string;
  readonly href: Href;
  readonly icon: IconName;
};

export function PortalNavigation({
  pathname,
  tabs,
  showLogout = true,
}: {
  pathname: string;
  tabs: readonly PortalTab[];
  showLogout?: boolean;
}) {
  const { signOut } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(false);
    try {
      await signOut();
    } catch {
      setLoggingOut(false);
      setLogoutError(true);
    }
  }

  return (
    <>
      {logoutError && (
        <Text accessibilityRole="alert" style={s.logoutError}>
          Couldn’t log out. Please try again.
        </Text>
      )}
      <View style={s.nav}>
        {tabs.map(({ label, href, icon }) => {
          const selected = pathname === href;
          return (
            <Link key={String(href)} href={href} replace asChild>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                style={StyleSheet.flatten([s.tab, selected && s.selected])}
              >
                <AppIcon name={icon} color={selected ? green : '#526157'} />
                <Text style={[s.tabText, selected && s.tabTextSelected]}>{label}</Text>
              </Pressable>
            </Link>
          );
        })}
        {showLogout && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log out"
            disabled={loggingOut}
            onPress={handleLogout}
            style={({ pressed }) => [s.tab, (pressed || loggingOut) && s.logoutMuted]}
          >
            <AppIcon name="logout" color="#526157" />
            <Text style={s.tabText}>Log out</Text>
          </Pressable>
        )}
      </View>
    </>
  );
}
