import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { styles as s } from '../styles/portal.styles';

export function Card({ title, action, onPress, children }: {
  title: string; action?: string; onPress?: () => void; children: ReactNode;
}) {
  return (
    <View style={s.card}>
      <View style={s.spread}>
        <Text style={s.heading}>{title}</Text>
        {action && (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}>
            <Text style={s.link}>{action} ›</Text>
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}
