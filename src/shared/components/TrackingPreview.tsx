import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import { styles as s } from '../styles/portal.styles';

export type MapMarker = {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  kind?: 'truck' | 'home';
};

export type TrackingPreviewProps = {
  message?: string;
  markers?: MapMarker[];
  path?: { latitude: number; longitude: number }[];
  height?: number;
  children?: ReactNode;
};

export function TrackingPreview({
  message = 'No tracking data available.',
  height = 200,
  children,
}: TrackingPreviewProps) {
  return (
    <View style={[s.map, { height }]}>
      <Image
        source={require('@/assets/images/admin/map-background.svg')}
        contentFit="fill"
        style={s.mapBackground}
        accessible={false}
      />
      {children}
      <Text style={s.mapMessage}>{message}</Text>
    </View>
  );
}
