import { useState } from 'react';
import { useAdminSession } from '../auth/AdminSession';
import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AdminIcon } from '../components/AdminIcon';
import { green, styles as s } from '../styles/admin.styles';
import { adminTabs } from './adminTabs';

export function AdminNavigation({ pathname }: { pathname: string }) {
  const { signOut } = useAdminSession();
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

  return <>
    {logoutError && <Text accessibilityRole="alert" style={s.logoutError}>Couldn’t log out. Please try again.</Text>}
    <View style={s.nav}>
    {adminTabs.map(({ label, href }) => {
      const selected = pathname === href || (label === 'Dashboard' && pathname === '/admin');
      return <Link key={href} href={href} replace asChild>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected }} style={StyleSheet.flatten([s.tab, selected && s.selected])}>
          <AdminIcon name={label} color={selected ? green : '#526157'} />
          <Text style={s.tabText}>{label}</Text>
        </Pressable>
      </Link>;
    })}
      <Pressable accessibilityRole="button" accessibilityLabel="Log out" disabled={loggingOut}
        onPress={handleLogout} style={({ pressed }) => [s.tab, (pressed || loggingOut) && s.logoutMuted]}>
        <AdminIcon name="logout" color="#526157" />
        <Text style={s.tabText}>Log out</Text>
      </Pressable>
    </View>
  </>;
}
