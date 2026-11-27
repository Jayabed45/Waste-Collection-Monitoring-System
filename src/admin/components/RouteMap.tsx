import { Image } from 'expo-image';
import { styles as s } from '../styles/admin.styles';

export function RouteMap() {
  return <Image accessible accessibilityLabel="Sample collection route with five stops" source={require('@/assets/images/admin/map.svg')} style={s.map} contentFit="fill" />;
}
