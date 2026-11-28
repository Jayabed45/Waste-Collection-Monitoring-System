import { Text, View } from 'react-native';
import { styles as s } from '../styles/portal.styles';

const tones: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  active: 'success',
  collected: 'success',
  completed: 'success',
  resolved: 'success',
  available: 'success',
  pending: 'warning',
  paused: 'warning',
  reviewing: 'warning',
  maintenance: 'warning',
  scheduled: 'success',
  open: 'warning',
  missed: 'danger',
  cancelled: 'danger',
  suspended: 'danger',
  retired: 'danger',
  skipped: 'neutral',
  closed: 'neutral',
  inactive: 'neutral',
  read: 'neutral',
};

export function StatusBadge({ status }: { status: string }) {
  const tone = tones[status] ?? 'neutral';
  return (
    <View
      style={[
        s.metricBadge,
        tone === 'warning' && s.badgeWarning,
        tone === 'danger' && s.badgeDanger,
        tone === 'neutral' && s.badgeNeutral,
      ]}
    >
      <View
        style={[
          s.metricStatusDot,
          tone === 'warning' && s.dotWarning,
          tone === 'danger' && s.dotDanger,
          tone === 'neutral' && s.dotNeutral,
        ]}
      />
      <Text
        style={[
          s.metricBadgeText,
          tone === 'warning' && s.badgeTextWarning,
          tone === 'danger' && s.badgeTextDanger,
          tone === 'neutral' && s.badgeTextNeutral,
        ]}
      >
        {status}
      </Text>
    </View>
  );
}
