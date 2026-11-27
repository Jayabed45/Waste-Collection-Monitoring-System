import { Text, View } from 'react-native';
import { styles as s } from '../styles/admin.styles';

export function SummaryRow({ label, value }: { label: string; value: string | number }) {
  return <View style={s.line}><Text style={s.label}>{label}</Text><Text>{value}</Text></View>;
}
