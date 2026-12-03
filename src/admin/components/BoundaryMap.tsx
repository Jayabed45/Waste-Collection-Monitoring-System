import { useEffect, useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
  type CameraRef,
  type PressEvent,
} from '@maplibre/maplibre-react-native';
import { StyleSheet, View } from 'react-native';
import { displayedOutline, type BoundaryMapProps, type Position } from './areaGeometry';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const coordinate = ([longitude, latitude]: Position): [number, number] => [longitude, latitude];

const styles = StyleSheet.create({
  map: { height: 270, width: '100%' },
  pickup: {
    backgroundColor: '#176442', borderRadius: 16, padding: 4,
    borderWidth: 2, borderColor: 'white',
  },
  start: {
    backgroundColor: '#b43c24', borderRadius: 16, padding: 5,
    borderWidth: 2, borderColor: 'white',
  },
  truck: {
    backgroundColor: '#0d6efd', borderRadius: 16, padding: 5,
    borderWidth: 2, borderColor: 'white',
  },
  household: { borderRadius: 14, padding: 3, borderWidth: 1.5, borderColor: 'white' },
  areaPin: { backgroundColor: '#b43c24', borderRadius: 18, padding: 4, borderWidth: 2, borderColor: 'white' },
  corner: {
    backgroundColor: '#19734a', borderRadius: 10, width: 20, height: 20,
    alignItems: 'center', justifyContent: 'center', borderColor: '#fff', borderWidth: 1,
  },
});

export function BoundaryMap(props: BoundaryMapProps) {
  const {
    focus, outline, outlines, draft, onPoint, areaPoint, startPoint, routePath, routeHead,
    pickupPoint, households, onHousehold,
  } = props;
  const camera = useRef<CameraRef | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const lastTap = useRef<{ time: number; point: [number, number] } | null>(null);
  const polygons = displayedOutline(props);
  const initialCenter: Position = focus?.bounds
    ? [
      (focus.bounds[0][0] + focus.bounds[1][0]) / 2,
      (focus.bounds[0][1] + focus.bounds[1][1]) / 2,
    ]
    : [122, 12.5];

  useEffect(() => {
    if (!mapLoaded) return;
    const boundsPoints = (focus?.bounds ?? (outlines?.length ? outlines.flat(3) : outline.flat(2)))
      .map(coordinate);
    if (boundsPoints.length === 2 && focus?.bounds) {
      const [[west, south], [east, north]] = boundsPoints;
      camera.current?.fitBounds([west, south, east, north], {
        padding: { top: 20, bottom: 20, left: 20, right: 20 }, duration: 250,
      });
      return;
    }
    if (boundsPoints.length) {
      const longitudes = boundsPoints.map(point => point[0]);
      const latitudes = boundsPoints.map(point => point[1]);
      camera.current?.fitBounds(
        [Math.min(...longitudes), Math.min(...latitudes), Math.max(...longitudes), Math.max(...latitudes)],
        { padding: { top: 20, bottom: 20, left: 20, right: 20 }, duration: 250 },
      );
    }
  }, [mapLoaded, focus, outline, outlines]);

  const onMapPress = (event: { nativeEvent: PressEvent }) => {
    const now = Date.now();
    const pixel = event.nativeEvent.point;
    const previous = lastTap.current;
    if (previous && now - previous.time <= 700 &&
      Math.hypot(pixel[0] - previous.point[0], pixel[1] - previous.point[1]) <= 40) {
      lastTap.current = null;
      onPoint(event.nativeEvent.lngLat);
      return;
    }
    lastTap.current = { time: now, point: pixel };
  };

  const onMapLongPress = (event: { nativeEvent: PressEvent }) => {
    lastTap.current = null;
    onPoint(event.nativeEvent.lngLat);
  };

  return (
    <Map
      style={styles.map}
      mapStyle={MAP_STYLE}
      attribution
      attributionPosition={{ bottom: 6, left: 6 }}
      logo
      logoPosition={{ bottom: 6, right: 6 }}
      androidView="texture"
      compass={false}
      doubleTapZoom={false}
      onPress={onMapPress}
      onLongPress={onMapLongPress}
      onDidFinishLoadingMap={() => setMapLoaded(true)}
      onDidFailLoadingMap={() => console.warn('MapLibre failed to load the map style or tiles.')}
    >
      <Camera
        ref={camera}
        initialViewState={{ center: coordinate(initialCenter), zoom: focus ? 14 : 5 }}
        minZoom={2}
        maxZoom={20}
      />

      {polygons.length > 0 && (
        <GeoJSONSource
          id="service-area-source"
          data={{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polygons } }}
        >
          <Layer
            id="service-area-fill"
            type="fill"
            paint={{ 'fill-color': '#1d7e54', 'fill-opacity': 0.24, 'fill-outline-color': '#19734a' }}
          />
          <Layer
            id="service-area-outline"
            type="line"
            paint={{ 'line-color': '#19734a', 'line-width': 3 }}
          />
        </GeoJSONSource>
      )}

      {routePath && routePath.length >= 2 && (
        <LineSource id="route-path" coordinates={routePath} color="#0d6efd" width={4} />
      )}
      {draft && draft.length >= 2 && (
        <LineSource id="draft-outline" coordinates={draft} color="#19734a" width={3} />
      )}

      {pickupPoint && (
        <Marker lngLat={coordinate(pickupPoint)} anchor="center">
          <View style={styles.pickup}>
            <MaterialIcons name="delete" size={22} color="white" />
          </View>
        </Marker>
      )}
      {areaPoint && (
        <Marker lngLat={coordinate(areaPoint)} anchor="bottom">
          <View style={styles.areaPin}>
            <MaterialIcons name="place" size={24} color="white" />
          </View>
        </Marker>
      )}
      {startPoint && (
        <Marker lngLat={coordinate(startPoint)} anchor="center">
          <View style={styles.start}>
            <MaterialIcons name="flag" size={20} color="white" />
          </View>
        </Marker>
      )}
      {routeHead && (
        <Marker lngLat={coordinate(routeHead)} anchor="center">
          <View style={styles.truck}>
            <MaterialIcons name="local-shipping" size={20} color="white" />
          </View>
        </Marker>
      )}
      {households?.map(home => (
        <Marker
          key={home.id}
          id={home.id}
          lngLat={[home.longitude, home.latitude]}
          anchor="center"
          onPress={event => {
            event.stopPropagation();
            onHousehold?.(home.id);
          }}
        >
          <View style={[styles.household, { backgroundColor: home.waste_description ? '#b85c12' : '#275c88' }]}>
            <MaterialIcons name="delete" size={16} color="white" />
          </View>
        </Marker>
      ))}
      {draft?.map((point, index) => (
        <Marker key={`draft-point-${index}`} lngLat={coordinate(point)} anchor="center">
          <View style={styles.corner} />
        </Marker>
      ))}
    </Map>
  );
}

function LineSource({
  id,
  coordinates,
  color,
  width,
}: {
  id: string;
  coordinates: Position[];
  color: string;
  width: number;
}) {
  const data: GeoJSON.Feature<GeoJSON.LineString> = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: coordinates.map(coordinate) },
  };
  return (
    <GeoJSONSource id={`${id}-source`} data={data}>
      <Layer id={id} type="line" style={{ lineColor: color, lineWidth: width, lineCap: 'round', lineJoin: 'round' }} />
    </GeoJSONSource>
  );
}
