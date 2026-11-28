import { Image } from 'expo-image';

const icons = {
  logout: require('@/assets/images/admin/logout.svg'),
  clipboard: require('@/assets/images/admin/clipboard.svg'),
  Dashboard: require('@/assets/images/admin/Dashboard.svg'),
  Collections: require('@/assets/images/admin/Collections.svg'),
  Routes: require('@/assets/images/admin/Routes.svg'),
  Residents: require('@/assets/images/admin/Residents.svg'),
  Reports: require('@/assets/images/admin/Reports.svg'),
  calendar: require('@/assets/images/admin/calendar.svg'),
  bell: require('@/assets/images/admin/bell.svg'),
  truck: require('@/assets/images/login/truck.svg'),
};

export type IconName = keyof typeof icons;

export function AppIcon({ name, size = 20, color = '#356642' }: {
  name: IconName; size?: number; color?: string;
}) {
  return <Image source={icons[name]} tintColor={color} style={{ width: size, height: size }} />;
}
