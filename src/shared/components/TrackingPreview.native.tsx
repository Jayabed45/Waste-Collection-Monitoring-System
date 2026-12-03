import { useCallback, useEffect, useRef, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { TrackingPreviewProps } from './TrackingPreview';
import { useRoadRoute } from '../data/fetchRoadRoute';
import { forest, styles as s } from '../styles/portal.styles';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const DEFAULT_CENTER: [number, number] = [120.9842, 14.5995];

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
  map: { ...StyleSheet.absoluteFill },
  overlay: { padding: 8, gap: 6, alignItems: 'flex-start' },
  zoomControls: {
    position: 'absolute', top: 10, right: 10, zIndex: 10, gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.94)', borderRadius: 10, padding: 4,
    borderWidth: 1, borderColor: '#d0ddd3',
  },
  zoomBtn: {
    minWidth: 32, height: 28, borderRadius: 7, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 6, backgroundColor: '#f3f7f4',
  },
  zoomBtnPressed: { backgroundColor: '#dcebe0' },
  zoomBtnText: { fontSize: 13, fontWeight: '700', color: '#123e24' },
  truckBadge: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: '#15558a',
    borderWidth: 2, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center',
  },
  trashBadge: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: '#16822e',
    borderWidth: 2, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center',
  },
});

export function TrackingPreview({
  message = 'No tracking data available.',
  markers = [],
  path,
  height = 220,
  children,
}: TrackingPreviewProps) {
  const camera = useRef<CameraRef | null>(null);
  const zoom = useRef(12);
  const [mapLoaded, setMapLoaded] = useState(false);
  const roadPath = useRoadRoute(path);
  const primary = roadPath[0] ?? markers[0];
  const hasPrimary = Boolean(primary);
  const primaryLongitude = primary?.longitude ?? DEFAULT_CENTER[0];
  const primaryLatitude = primary?.latitude ?? DEFAULT_CENTER[1];
  const primaryCoordinate: [number, number] = [primaryLongitude, primaryLatitude];

  const fitMap = useCallback(() => {
    if (!hasPrimary) {
      zoom.current = 12;
      camera.current?.flyTo({ center: DEFAULT_CENTER, zoom: zoom.current, duration: 350 });
      return;
    }
    const points = [...roadPath, ...markers];
    const longitudes = points.map(point => point.longitude);
    const latitudes = points.map(point => point.latitude);
    const west = Math.min(...longitudes);
    const east = Math.max(...longitudes);
    const south = Math.min(...latitudes);
    const north = Math.max(...latitudes);
    if (points.length > 1 && (east !== west || north !== south)) {
      camera.current?.fitBounds([west, south, east, north], {
        padding: { top: 44, right: 44, bottom: 54, left: 44 }, duration: 400,
      });
      return;
    }
    zoom.current = 14;
    camera.current?.flyTo({ center: [primaryLongitude, primaryLatitude], zoom: zoom.current, duration: 350 });
  }, [hasPrimary, primaryLongitude, primaryLatitude, roadPath, markers]);

  useEffect(() => {
    if (mapLoaded) fitMap();
  }, [fitMap, mapLoaded]);

  const zoomBy = (delta: number) => {
    zoom.current = Math.min(20, Math.max(2, zoom.current + delta));
    camera.current?.zoomTo(zoom.current, { duration: 220 });
  };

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
      <Map
        style={ls.map}
        mapStyle={MAP_STYLE}
        attribution
        attributionPosition={{ bottom: 8, left: 8 }}
        logo
        logoPosition={{ bottom: 8, right: 8 }}
        androidView="texture"
        compass={false}
        onRegionDidChange={(event: { nativeEvent: ViewStateChangeEvent }) => {
          zoom.current = event.nativeEvent.zoom;
        }}
        onDidFinishLoadingMap={() => setMapLoaded(true)}
        onDidFailLoadingMap={() => console.warn('MapLibre failed to load the map style or tiles.')}
      >
        <Camera
          ref={camera}
          initialViewState={{ center: primaryCoordinate, zoom: 14 }}
          minZoom={2}
          maxZoom={20}
        />
        {roadPath.length > 1 && (
          <ShapeLine
            id="tracking-route"
            coordinates={roadPath.map(point => [point.longitude, point.latitude])}
            color={forest}
            width={4}
          />
        )}
        {markers.map(marker => (
          <Marker
            key={marker.id}
            id={marker.id}
            lngLat={[marker.longitude, marker.latitude]}
            anchor="center"
            onPress={event => event.stopPropagation()}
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
      </Map>

      <View style={ls.zoomControls}>
        <Pressable accessibilityRole="button" accessibilityLabel="Zoom in map"
          onPress={() => zoomBy(1)} style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}>
          <Text style={ls.zoomBtnText}>+</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Zoom out map"
          onPress={() => zoomBy(-1)} style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}>
          <Text style={ls.zoomBtnText}>−</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Reset map zoom"
          onPress={fitMap} style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}>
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

function ShapeLine({
  id,
  coordinates,
  color,
  width,
}: {
  id: string;
  coordinates: [number, number][];
  color: string;
  width: number;
}) {
  const data: GeoJSON.Feature<GeoJSON.LineString> = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates },
  };
  return (
    <GeoJSONSource id={`${id}-source`} data={data}>
      <Layer id={id} type="line" style={{ lineColor: color, lineWidth: width, lineCap: 'round', lineJoin: 'round' }} />
    </GeoJSONSource>
  );
}
