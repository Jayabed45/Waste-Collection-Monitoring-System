import { createElement } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { TrackingPreviewProps } from './TrackingPreview';
import { styles as s } from '../styles/portal.styles';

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
  overlay: {
    position: 'relative',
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
  const primary = markers[0];

  if (path?.length) {
    return (
      <View style={[ls.container, { height }]}>
        <RouteMap path={path} markers={markers} />
        <View style={ls.overlay}>{children}<Text style={s.mapMessage}>{message}</Text></View>
      </View>
    );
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

  const delta = 0.008;
  const bbox = [
    primary.longitude - delta,
    primary.latitude - delta,
    primary.longitude + delta,
    primary.latitude + delta,
  ].join(',');
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${primary.latitude},${primary.longitude}`;

  return (
    <View style={[ls.container, { height }]}>
      {createElement('iframe', {
        src,
        title: primary.title,
        style: {
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          border: 0,
        },
        loading: 'lazy',
      })}
      <View style={ls.overlay}>
        {children}
        <Text style={s.mapMessage}>{message}</Text>
      </View>
    </View>
  );
}

type Point = { latitude: number; longitude: number };

function project(point: Point) {
  const lat = Math.max(-85, Math.min(85, point.latitude)) * Math.PI / 180;
  return { x: (point.longitude + 180) / 360, y: (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 };
}

function RouteMap({ path, markers = [] }: Required<Pick<TrackingPreviewProps, 'path' | 'markers'>>) {
  const points = [...path, ...markers].map(project);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const zoom = Math.max(0, Math.min(17, Math.floor(Math.log2(1 / Math.max(right-left, bottom-top, 0.000001)))));
  const scale = 256 * 2 ** zoom;
  const x = (left + right) * scale / 2 - 185, y = (top + bottom) * scale / 2 - 155;
  const tiles = [];
  for (let i = Math.floor(x / 256); i <= Math.floor((x + 370) / 256); i++) {
    for (let j = Math.floor(y / 256); j <= Math.floor((y + 310) / 256); j++) {
      if (j < 0 || j >= 2 ** zoom) continue;
      const col = (i + 2 ** zoom) % 2 ** zoom;
      tiles.push(<image key={i + ',' + j} x={i*256} y={j*256} width={256} height={256}
        href={`https://tile.openstreetmap.org/${zoom}/${col}/${j}.png`} />);
    }
  }
  return <svg width="100%" height="100%" style={{ position: 'absolute' }} role="img"
    aria-label="Assigned collection route and ordered household stops" viewBox={[x,y,370,310].join(' ')}>
    {tiles}
    <polyline fill="none" stroke="#216842" strokeWidth={3}
      points={path.map(p => { const {x,y} = project(p); return [x*scale,y*scale].join(','); }).join(' ')} />
    {markers.map(m => {
      const { x, y } = project(m);
      return <g key={m.id} transform={`translate(${x*scale} ${y*scale})`}>
        <title>{m.title}</title><circle r={8} fill={m.kind === 'truck' ? '#15558a' : '#216842'} />
        <text textAnchor="middle" y={3} fontSize={9} fill="white">{m.kind === 'truck' ? 'T' : m.title.split('.')[0]}</text>
      </g>;
    })}
    <a href="https://www.openstreetmap.org/copyright"><text x={x+4} y={y+13} fontSize={10} stroke="white" strokeWidth={2} paintOrder="stroke">? OpenStreetMap contributors</text></a>
  </svg>;
}
