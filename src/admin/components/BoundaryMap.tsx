import { useEffect, useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { View } from 'react-native';
import MapView, { Marker, Polygon, Polyline } from 'react-native-maps';
import { displayedOutline, type BoundaryMapProps, type Position } from './areaGeometry';

const coordinate = ([longitude, latitude]: Position) => ({ longitude, latitude });

export function BoundaryMap(props: BoundaryMapProps) {
  const { focus, outline, outlines, draft, onPoint, startPoint, routePath, routeHead } = props;
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const outlinePoints = (outlines?.length ? outlines.flat(3) : outline.flat(2));
    const points = (focus?.bounds ?? outlinePoints).map(coordinate);
    if (points.length) map.current?.fitToCoordinates(points, {
      edgePadding: { top: 20, bottom: 20, left: 20, right: 20 }, animated: Boolean(focus),
    });
  }, [ready, focus, outline, outlines]);
  return <MapView ref={map} style={{ height: 270 }} onMapReady={() => setReady(true)}
    initialRegion={{ latitude: 12.5, longitude: 122, latitudeDelta: 14, longitudeDelta: 14 }}
    zoomTapEnabled={false}
    onDoublePress={event => { const { longitude, latitude } = event.nativeEvent.coordinate; onPoint([longitude, latitude]); }}>
    {displayedOutline(props).map(([ring, ...holes], i) =>
      <Polygon key={i} coordinates={ring.map(coordinate)} holes={holes.map(h => h.map(coordinate))}
        fillColor="rgba(29,126,84,0.24)" strokeColor="#19734a" strokeWidth={3} />)}
    {routePath && routePath.length >= 2 && (
      <Polyline coordinates={routePath.map(coordinate)} strokeColor="#0d6efd" strokeWidth={4} />
    )}
    {props.pickupPoint && <Marker coordinate={coordinate(props.pickupPoint)} title="Trash pickup point" anchor={{ x: 0.5, y: 0.5 }}>
      <View style={{ backgroundColor: '#176442', borderRadius: 16, padding: 4, borderWidth: 2, borderColor: 'white' }}>
        <MaterialIcons name="delete" size={22} color="white" />
      </View>
    </Marker>}
    {startPoint && <Marker coordinate={coordinate(startPoint)} title="Route start point" anchor={{ x: 0.5, y: 0.5 }}>
      <View style={{ backgroundColor: '#b43c24', borderRadius: 16, padding: 5, borderWidth: 2, borderColor: 'white' }}>
        <MaterialIcons name="flag" size={20} color="white" />
      </View>
    </Marker>}
    {routeHead && <Marker coordinate={coordinate(routeHead)} title="Collection truck" anchor={{ x: 0.5, y: 0.5 }}>
      <View style={{ backgroundColor: '#0d6efd', borderRadius: 16, padding: 5, borderWidth: 2, borderColor: 'white' }}>
        <MaterialIcons name="local-shipping" size={20} color="white" />
      </View>
    </Marker>}
    {props.households?.map(home => <Marker key={home.id}
      coordinate={{ latitude: home.latitude, longitude: home.longitude }}
      title={home.resident_name || 'Resident'} description={home.address}
      anchor={{ x: 0.5, y: 0.5 }}
      onPress={event => { event.stopPropagation(); props.onHousehold?.(home.id); }}>
      <View style={{
        backgroundColor: home.waste_description ? '#b85c12' : '#275c88',
        borderRadius: 14, padding: 3, borderWidth: 1.5, borderColor: 'white',
      }}>
        <MaterialIcons name="delete" size={16} color="white" />
      </View>
    </Marker>)}
    {draft?.length === 2 && <Polyline coordinates={draft.map(coordinate)} strokeColor="#19734a" />}
    {draft?.map((p, i) => <Marker key={i} coordinate={coordinate(p)} title={'Corner ' + (i + 1)} />)}
  </MapView>;
}
