import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { displayedOutline, type BoundaryMapProps, type Position } from './areaGeometry';

const latLng = ([lng, lat]: Position): [number, number] => [lat, lng];

export function BoundaryMap(props: BoundaryMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{ L: typeof Leaflet; map: Leaflet.Map } | null>(null);
  const { outline, outlines, draft, focus, onPoint, pickupPoint, startPoint, routePath, routeHead, households, onHousehold } = props;
  useEffect(() => {
    let disposed = false;
    let map: Leaflet.Map | undefined;
    void import('leaflet').then(L => {
      if (disposed || !container.current) return;
      map = L.map(container.current, { doubleClickZoom: false }).setView([12.5, 122], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      setReady({ L, map });
    });
    return () => { disposed = true; map?.remove(); };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const outlinePoints = (outlines?.length ? outlines.flat(3) : outline.flat(2));
    const points = focus?.bounds ?? outlinePoints;
    if (points.length) ready.map.fitBounds(points.map(latLng), { padding: [18, 18], maxZoom: 18 });
  }, [ready, focus, outline, outlines]);
  useEffect(() => {
    if (!ready) return;
    const { map, L } = ready;
    const layer = L.layerGroup().addTo(map);
    displayedOutline({ outline, outlines, draft, focus, onPoint }).forEach(poly =>
      L.polygon(poly.map(r => r.map(latLng)), { color: '#19734a', interactive: false }).addTo(layer));
    if (routePath && routePath.length >= 2) {
      L.polyline(routePath.map(latLng), { color: '#0d6efd', weight: 4, interactive: false }).addTo(layer);
    }
    if (draft?.length === 2) L.polyline(draft.map(latLng), { interactive: false }).addTo(layer);
    draft?.forEach(p => L.circleMarker(latLng(p), { radius: 4, interactive: false }).addTo(layer));
    if (pickupPoint) L.marker(latLng(pickupPoint), {
      title: 'Trash pickup point', interactive: false,
      icon: L.divIcon({ className: '', iconSize: [32, 32], iconAnchor: [16, 16],
        html: '<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#176442" stroke="white" stroke-width="2"/><path fill="white" d="M10 12h12l-1 12H11zM9 9h5V7h4v2h5v2H9z"/></svg>' }),
    }).addTo(layer);
    if (startPoint) L.marker(latLng(startPoint), {
      title: 'Route start point', interactive: false,
      icon: L.divIcon({ className: '', iconSize: [32, 32], iconAnchor: [16, 16],
        html: '<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="#b43c24" stroke="white" stroke-width="2"/><path fill="white" d="M11 8v16h2v-6h8l-2-4 2-4h-8V8z"/></svg>' }),
    }).addTo(layer);
    if (routeHead) L.marker(latLng(routeHead), {
      title: 'Collection truck', interactive: false,
      icon: L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15],
        html: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#0d6efd" stroke="white" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="white"/></svg>' }),
    }).addTo(layer);
    const click = (event: Leaflet.LeafletMouseEvent) => onPoint([event.latlng.lng, event.latlng.lat]);
    map.on('dblclick', click);
    return () => { layer.remove(); map.off('dblclick', click); };
  }, [ready, outline, outlines, draft, focus, onPoint, pickupPoint, startPoint, routePath, routeHead]);
  useEffect(() => {
    if (!ready || !households) return;
    const layer = ready.L.layerGroup().addTo(ready.map);
    for (const home of households) {
      const label = document.createElement('span');
      label.textContent = home.resident_name || 'Resident';
      const fill = home.waste_description ? '#b85c12' : '#275c88';
      ready.L.marker([home.latitude, home.longitude], {
        icon: ready.L.divIcon({
          className: '', iconSize: [26, 26], iconAnchor: [13, 13],
          html: `<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="${fill}" stroke="white" stroke-width="2"/><path fill="white" d="M10 12h12l-1 12H11zM9 9h5V7h4v2h5v2H9z"/></svg>`,
        }),
      }).bindTooltip(label).on('click', () => onHousehold?.(home.id)).addTo(layer);
    }
    return () => { layer.remove(); };
  }, [ready, households, onHousehold]);
  return <div ref={container} aria-label="Service area boundary map" style={{ height: 270, width: '100%', zIndex: 0 }} />;
}
