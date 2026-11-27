import { Text, View } from 'react-native';
import { routes } from '../data/dashboard';
import { AdminIcon } from './AdminIcon';
import { styles as s } from '../styles/admin.styles';

export function Schedule({ all = false }) {
  return (all ? routes : routes.slice(0, 3)).map(route =>
    <View key={route.area} style={s.line}><AdminIcon name="calendar" size={16} />
      <Text style={s.label}>Brgy. {route.area}</Text><Text style={s.muted}>{route.time}</Text>
    </View>);
}
