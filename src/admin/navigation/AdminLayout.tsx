import { Slot, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ComponentRef, useEffect, useRef } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { styles as s } from '../styles/admin.styles';
import { AdminHeader } from './AdminHeader';
import { AdminNavigation } from './AdminNavigation';

export default function AdminLayout() {
  const pathname = usePathname();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [pathname]);

  return <SafeAreaView style={s.screen}>
    <StatusBar style="light" />
    <AdminHeader key={pathname} />
    <View style={s.surface}>
      <ScrollView ref={scroll} contentContainerStyle={s.content}>
        <Slot />
      </ScrollView>
      <AdminNavigation pathname={pathname} />
    </View>
  </SafeAreaView>;
}
