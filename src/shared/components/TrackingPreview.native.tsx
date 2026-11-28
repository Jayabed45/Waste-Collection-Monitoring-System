import { useEffect, useRef } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

import type { TrackingPreviewProps } from './TrackingPreview';
import { forest, green, styles as s } from '../styles/portal.styles';

const DEFAULT_REGION = {
  latitude: 14.5995,
  longitude: 120.9842,
  latitudeDelta: 0.025,
  longitudeDelta: 0.025,
};

const ls = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#e7ebe6',
    borderWidth: 1,
    borderColor: '#dfe5e0',
    justifyContent: 'flex-end',
  },
  map: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  overlay: {
    padding: 8,
    gap: 6,
    alignItems: 'flex-start',
  },
});

export function TrackingPreview({
  message = 'No tracking data available.',
  markers = [],
  path,
  height = 220,
  children,
}: TrackingPreviewProps) {
  const mapRef = useRef<MapView | null>(null);
  const primary = markers[0] ?? path?.[0];
  const primaryLat = primary?.latitude;
  const primaryLng = primary?.longitude;

  const bounds = path?.length ? [...path, ...markers] : [];
  const latitudes = bounds.map(point => point.latitude);
  const longitudes = bounds.map(point => point.longitude);
  const minLat = Math.min(...latitudes), maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes), maxLng = Math.max(...longitudes);
  useEffect(() => {
    if (primaryLat == null || primaryLng == null || !mapRef.current) return;
    mapRef.current.animateToRegion(
      {
        latitude: Number.isFinite(minLat) ? (maxLat + minLat) / 2 : primaryLat,
        longitude: Number.isFinite(minLng) ? (maxLng + minLng) / 2 : primaryLng,
        latitudeDelta: Math.max(0.015, (maxLat - minLat) * 1.5),
        longitudeDelta: Math.max(0.015, (maxLng - minLng) * 1.5),
      },
      450,
    );
  }, [primaryLat, primaryLng, minLat, maxLat, minLng, maxLng]);

  if (!primary) {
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

  return (
    <View style={[ls.container, { height }]}>
      <MapView
        ref={mapRef}
        style={ls.map}
        initialRegion={{
          ...DEFAULT_REGION,
          latitude: primary.latitude,
          longitude: primary.longitude,
        }}
        showsUserLocation
        showsMyLocationButton={false}
      >
        {path && path.length > 1 && <Polyline coordinates={path} strokeColor={forest} strokeWidth={4} />}
        {markers.map(marker => (
          <Marker
            key={marker.id}
            coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
            title={marker.title}
            description={marker.subtitle}
            pinColor={marker.kind === 'home' ? forest : green}
          />
        ))}
      </MapView>
      <View pointerEvents="box-none" style={ls.overlay}>
        {children}
        <Text style={s.mapMessage}>{message}</Text>
      </View>
    </View>
  );
}
