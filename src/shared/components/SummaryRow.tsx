import { Text, View } from 'react-native';
import { styles as s } from '../styles/portal.styles';

export function SummaryRow({ label, value, last }: { label: string; value: string | number; last?: boolean }) {
  return (
    <View style={[s.line, last && s.lineLast]}>
      <Text style={s.label}>{label}</Text>
      <Text style={s.valueText}>{value}</Text>
    </View>
  );
}
