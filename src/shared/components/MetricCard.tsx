import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { AppIcon, type IconName } from './AppIcon';
import { styles as s } from '../styles/portal.styles';

export function MetricCard({
  label,
  value,
  icon,
  curve = 'none',
  badge,
}: {
  label: string;
  value: string | number;
  icon: IconName;
  curve?: 'top' | 'bottom' | 'none';
  badge?: string;
}) {
  return (
    <View accessible style={s.metric}>
      {curve !== 'none' && (
        <Image
          accessible={false}
          source={require('@/assets/images/admin/metric-curve.svg')}
          contentFit="fill"
          style={[s.metricCurve, curve === 'top' ? s.metricCurveTop : s.metricCurveBottom]}
        />
      )}
      <View style={s.metricIcon}>
        <AppIcon name={icon} size={22} color="#16822e" />
      </View>
      <View style={s.metricBody}>
        <Text style={s.metricLabel}>{label}</Text>
        <View style={s.metricValues}>
          <Text style={s.metricValue}>{value}</Text>
          {badge ? (
            <View style={s.metricBadge}>
              <View style={s.metricStatusDot} />
              <Text style={s.metricBadgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
