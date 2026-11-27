import { Text, View } from 'react-native';
import { styles as s } from '../styles/admin.styles';

export function PageHeading({ title, description }: { title: string; description: string }) {
  return <View>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <Text style={s.muted}>{description}</Text>
  </View>;
}
