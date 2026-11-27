import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { AdminIcon } from '../components/AdminIcon';
import { Card } from '../components/Card';
import { routes } from '../data/dashboard';
import { styles as s } from '../styles/admin.styles';

export function AdminHeader() {
  const [showNotifications, setShowNotifications] = useState(false);
  return <>
    <View style={s.header}>
      <View style={s.brand}>
        <Image source={require('@/assets/images/login/truck.svg')} style={s.logo} />
        <View><Text style={s.brandName}>Waste Collection</Text><Text style={s.brandSub}>Monitoring System</Text></View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Notifications" style={s.action} onPress={() => setShowNotifications(show => !show)}>
          <AdminIcon name="bell" color="white" />
        </Pressable>
    </View>
    <Image
      source={require('@/assets/images/admin/header-wave.svg')}
      style={s.headerWave}
      contentFit="fill"
      accessible={false}
    />
    {showNotifications && <Card title="Notifications"><Text style={s.muted}>Next scheduled collection: Brgy. {routes[0].area}, {routes[0].time}.</Text></Card>}
  </>;
}
