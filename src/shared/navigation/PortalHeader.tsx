import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';

import { AppIcon } from '../components/AppIcon';
import { styles as s } from '../styles/portal.styles';

export function PortalHeader({
  subtitle,
  unreadCount = 0,
  onToggleNotifications,
}: {
  subtitle: string;
  unreadCount?: number;
  onToggleNotifications: () => void;
}) {
  return (
    <>
      <View style={s.header}>
        <View style={s.brand}>
          <Image source={require('@/assets/images/login/truck.svg')} style={s.logo} />
          <View>
            <Text style={s.brandName}>Waste Collection</Text>
            <Text style={s.brandSub}>{subtitle}</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={s.action}
          onPress={onToggleNotifications}
        >
          <AppIcon name="bell" color="white" />
          {unreadCount > 0 && <View style={s.bellDot} />}
        </Pressable>
      </View>
      <Image
        source={require('@/assets/images/admin/header-wave.svg')}
        style={s.headerWave}
        contentFit="fill"
        accessible={false}
      />
    </>
  );
}
