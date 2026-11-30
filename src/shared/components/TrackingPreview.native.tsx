import { useCallback, useEffect, useRef } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, type Region } from 'react-native-maps';

import type { TrackingPreviewProps } from './TrackingPreview';
import { useRoadRoute } from '../data/fetchRoadRoute';
import { forest, styles as s } from '../styles/portal.styles';

const DEFAULT_REGION = {
  latitude: 14.5995,
  longitude: 120.9842,
  latitudeDelta: 0.025,
  longitudeDelta: 0.025,
};

const ls = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#e7ebe6',
    borderWidth: 1,
    borderColor: '#d7e2d9',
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
  zoomControls: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: '#d0ddd3',
  },
  zoomBtn: {
    minWidth: 32,
    height: 28,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    backgroundColor: '#f3f7f4',
  },
  zoomBtnPressed: {
    backgroundColor: '#dcebe0',
  },
  zoomBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#123e24',
  },
  truckBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#15558a',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#16822e',
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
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
  const regionRef = useRef<Region | null>(null);
  const roadPath = useRoadRoute(path);
  const primary = roadPath[0] ?? markers[0];
  const primaryLat = primary?.latitude;
  const primaryLng = primary?.longitude;

  const bounds = [...roadPath, ...markers];
  const latitudes = bounds.map(point => point.latitude);
  const longitudes = bounds.map(point => point.longitude);
  const minLat = latitudes.length ? Math.min(...latitudes) : NaN;
  const maxLat = latitudes.length ? Math.max(...latitudes) : NaN;
  const minLng = longitudes.length ? Math.min(...longitudes) : NaN;
  const maxLng = longitudes.length ? Math.max(...longitudes) : NaN;

  const fitMap = useCallback(() => {
    if (primaryLat == null || primaryLng == null || !mapRef.current) return;
    const target: Region = {
      latitude: Number.isFinite(minLat) ? (maxLat + minLat) / 2 : primaryLat,
      longitude: Number.isFinite(minLng) ? (maxLng + minLng) / 2 : primaryLng,
      latitudeDelta: Number.isFinite(minLat) ? Math.max(0.01, (maxLat - minLat) * 1.5) : 0.015,
      longitudeDelta: Number.isFinite(minLng) ? Math.max(0.01, (maxLng - minLng) * 1.5) : 0.015,
    };
    regionRef.current = target;
    mapRef.current.animateToRegion(target, 400);
  }, [primaryLat, primaryLng, minLat, maxLat, minLng, maxLng]);

  useEffect(() => {
    fitMap();
  }, [fitMap]);

  function zoomBy(factor: number) {
    if (!mapRef.current || !regionRef.current) return;
    const next: Region = {
      ...regionRef.current,
      latitudeDelta: Math.min(80, Math.max(0.001, regionRef.current.latitudeDelta * factor)),
      longitudeDelta: Math.min(80, Math.max(0.001, regionRef.current.longitudeDelta * factor)),
    };
    regionRef.current = next;
    mapRef.current.animateToRegion(next, 220);
  }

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
        onRegionChangeComplete={reg => {
          regionRef.current = reg;
        }}
        zoomEnabled
        scrollEnabled
        showsUserLocation={false}
        showsMyLocationButton={false}
      >
        {roadPath.length > 1 && (
          <Polyline
            coordinates={roadPath}
            strokeColor={forest}
            strokeWidth={4}
          />
        )}
        {markers.map(marker => (
          <Marker
            key={marker.id}
            coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
            title={marker.title}
            description={marker.subtitle}
          >
            <View style={marker.kind === 'truck' ? ls.truckBadge : ls.trashBadge}>
              <MaterialCommunityIcons
                name={marker.kind === 'truck' ? 'truck' : 'delete'}
                size={marker.kind === 'truck' ? 16 : 14}
                color="#ffffff"
              />
            </View>
          </Marker>
        ))}
      </MapView>

      <View style={ls.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in map"
          onPress={() => zoomBy(0.5)}
          style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}
        >
          <Text style={ls.zoomBtnText}>+</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out map"
          onPress={() => zoomBy(2)}
          style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}
        >
          <Text style={ls.zoomBtnText}>−</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset map zoom"
          onPress={fitMap}
          style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}
        >
          <Text style={[ls.zoomBtnText, { fontSize: 10 }]}>Fit</Text>
        </Pressable>
      </View>

      <View pointerEvents="box-none" style={ls.overlay}>
        {children}
        <Text style={s.mapMessage}>{message}</Text>
      </View>
    </View>
  );
}
