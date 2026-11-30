import { useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MapMarker, TrackingPreviewProps } from './TrackingPreview';
import { useRoadRoute } from '../data/fetchRoadRoute';
import { styles as s } from '../styles/portal.styles';

const VIEW_W = 420;
const VIEW_H = 260;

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
  overlay: {
    position: 'relative',
    padding: 8,
    gap: 6,
    alignItems: 'flex-start',
    pointerEvents: 'none',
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
});

export function TrackingPreview({
  message = 'No tracking data available.',
  markers = [],
  path,
  height = 220,
  children,
}: TrackingPreviewProps) {
  const roadPath = useRoadRoute(path);
  if (roadPath.length > 0 || markers.length > 0) {
    return (
      <View style={[ls.container, { height }]}>
        <InteractiveRouteMap path={roadPath} markers={markers} />
        <View style={ls.overlay}>
          {children}
          <Text style={s.mapMessage}>{message}</Text>
        </View>
      </View>
    );
  }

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

type Point = { latitude: number; longitude: number };

function project(point: Point) {
  const lat = Math.max(-85, Math.min(85, point.latitude)) * Math.PI / 180;
  return { x: (point.longitude + 180) / 360, y: (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 };
}

function InteractiveRouteMap({
  path,
  markers = [],
}: {
  path: Point[];
  markers: MapMarker[];
}) {
  const [zoomOffset, setZoomOffset] = useState(0);
  const [pan, setPan] = useState({ dx: 0, dy: 0 });
  const dragRef = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);

  const fit = useMemo(() => {
    const pts = [...path, ...markers].map(project);
    const xs = pts.map(p => p.x);
    const ys = pts.map(p => p.y);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const span = Math.max(right - left, bottom - top, 0.0006);
    const baseZoom = Math.max(3, Math.min(16, Math.floor(Math.log2(1 / span))));
    return {
      centerX: (left + right) / 2,
      centerY: (top + bottom) / 2,
      baseZoom,
    };
  }, [path, markers]);

  const zoom = Math.max(3, Math.min(18, fit.baseZoom + zoomOffset));
  const scale = 256 * 2 ** zoom;
  const viewX = fit.centerX * scale - VIEW_W / 2 + pan.dx;
  const viewY = fit.centerY * scale - VIEW_H / 2 + pan.dy;

  const tiles = [];
  const maxTile = 2 ** zoom;
  for (let i = Math.floor(viewX / 256); i <= Math.floor((viewX + VIEW_W) / 256); i++) {
    for (let j = Math.floor(viewY / 256); j <= Math.floor((viewY + VIEW_H) / 256); j++) {
      if (j < 0 || j >= maxTile) continue;
      const col = ((i % maxTile) + maxTile) % maxTile;
      tiles.push(
        <image
          key={`${zoom}-${i}-${j}`}
          x={i * 256}
          y={j * 256}
          width={256}
          height={256}
          href={`https://tile.openstreetmap.org/${zoom}/${col}/${j}.png`}
        />,
      );
    }
  }

  const routePoints = path
    .map(p => {
      const pt = project(p);
      return `${pt.x * scale},${pt.y * scale}`;
    })
    .join(' ');

  function zoomBy(delta: number) {
    setZoomOffset(prev => {
      const nextZoom = Math.max(3, Math.min(18, fit.baseZoom + prev + delta));
      return nextZoom - fit.baseZoom;
    });
  }

  function resetView() {
    setZoomOffset(0);
    setPan({ dx: 0, dy: 0 });
  }

  return (
    <div
      style={{ position: 'absolute', inset: 0, cursor: 'grab', touchAction: 'none' }}
      onWheel={e => {
        e.preventDefault();
        zoomBy(e.deltaY < 0 ? 1 : -1);
      }}
      onPointerDown={e => {
        dragRef.current = { x: e.clientX, y: e.clientY, dx: pan.dx, dy: pan.dy };
        (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={e => {
        if (!dragRef.current) return;
        const dx = dragRef.current.dx - (e.clientX - dragRef.current.x);
        const dy = dragRef.current.dy - (e.clientY - dragRef.current.y);
        setPan({ dx, dy });
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    >
      <svg
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        role="img"
        aria-label="Live collection route and GPS map"
        viewBox={`${viewX} ${viewY} ${VIEW_W} ${VIEW_H}`}
      >
        {tiles}

        {path.length >= 2 && (
          <>
            <polyline
              fill="none"
              stroke="#ffffff"
              strokeOpacity={0.9}
              strokeWidth={6}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={routePoints}
            />
            <polyline
              fill="none"
              stroke="#16822e"
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={routePoints}
            />
          </>
        )}

        {markers.map(m => {
          const pt = project(m);
          const cx = pt.x * scale;
          const cy = pt.y * scale;
          if (m.kind === 'truck') {
            return (
              <g key={m.id} transform={`translate(${cx} ${cy})`}>
                <title>{m.subtitle ? `${m.title} (${m.subtitle})` : m.title}</title>
                <circle r={17} fill="#15558a" fillOpacity={0.2} />
                <circle r={12} fill="#15558a" stroke="#ffffff" strokeWidth={2.2} />
                {/* Truck silhouette icon */}
                <g transform="translate(-7, -6) scale(0.58)">
                  <path
                    fill="#ffffff"
                    d="M2 5h13v10H2V5zm14 3h4l3 4v3h-7V8zm-10.5 9.5a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm12 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"
                  />
                </g>
              </g>
            );
          }

          return (
            <g key={m.id} transform={`translate(${cx} ${cy})`}>
              <title>{m.subtitle ? `${m.title} (${m.subtitle})` : m.title}</title>
              <circle r={11} fill="#16822e" stroke="#ffffff" strokeWidth={2} />
              {/* Trash bin icon */}
              <g transform="translate(-6, -6.5) scale(0.5)">
                <path
                  fill="#ffffff"
                  d="M6 7h12l-1 13H7L6 7zm3-3h6l1 2H8l1-2zm-4 2h14v2H5V6z"
                />
              </g>
            </g>
          );
        })}

        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          <text
            x={viewX + 6}
            y={viewY + 14}
            fontSize={9.5}
            fill="#1f2937"
            stroke="#ffffff"
            strokeWidth={2.5}
            paintOrder="stroke"
          >
            © OpenStreetMap contributors
          </text>
        </a>
      </svg>

      <View style={ls.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom in map"
          onPress={() => zoomBy(1)}
          style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}
        >
          <Text style={ls.zoomBtnText}>+</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zoom out map"
          onPress={() => zoomBy(-1)}
          style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}
        >
          <Text style={ls.zoomBtnText}>−</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset map zoom"
          onPress={resetView}
          style={({ pressed }) => [ls.zoomBtn, pressed && ls.zoomBtnPressed]}
        >
          <Text style={[ls.zoomBtnText, { fontSize: 10 }]}>Fit</Text>
        </Pressable>
      </View>
    </div>
  );
}
