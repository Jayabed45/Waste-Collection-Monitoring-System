import { useEffect, useState } from 'react';
import type { LatLngPoint } from '../utils/residenceFilters';

const routeCache = new Map<string, LatLngPoint[]>();

function cacheKey(points: LatLngPoint[]): string {
  return points.map(p => `${p.longitude.toFixed(4)},${p.latitude.toFixed(4)}`).join(';');
}

/**
 * Fetches a road-following driving route from OSRM between ordered waypoints.
 * Falls back to the input waypoints if routing is unavailable.
 */
export async function fetchRoadRoute(
  points: LatLngPoint[],
  signal?: AbortSignal,
): Promise<LatLngPoint[]> {
  if (points.length < 2) return points;
  const key = cacheKey(points);
  const cached = routeCache.get(key);
  if (cached) return cached;

  const coords = points.map(p => `${p.longitude},${p.latitude}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`;

  const response = await fetch(url, { signal });
  if (!response.ok) return points;

  const json = (await response.json()) as {
    routes?: { geometry?: { coordinates?: [number, number][] } }[];
  };
  const geometry = json.routes?.[0]?.geometry?.coordinates;
  if (!geometry || geometry.length < 2) return points;

  const roadPoints = geometry.map(([longitude, latitude]) => ({ latitude, longitude }));
  routeCache.set(key, roadPoints);
  return roadPoints;
}

/**
 * Resolves a road-following polyline for `waypoints`, returning `waypoints`
 * immediately while the street geometry loads or if offline.
 */
export function useRoadRoute(waypoints: LatLngPoint[] | undefined): LatLngPoint[] {
  const key = waypoints && waypoints.length >= 2 ? cacheKey(waypoints) : '';
  const [resolved, setResolved] = useState<{ key: string; points: LatLngPoint[] } | null>(null);

  useEffect(() => {
    if (!waypoints || waypoints.length < 2 || !key || routeCache.has(key)) return;

    const controller = new AbortController();
    void fetchRoadRoute(waypoints, controller.signal)
      .then(points => {
        if (!controller.signal.aborted) {
          setResolved({ key, points });
        }
      })
      .catch(() => {
        // Keep straight-line fallback when offline or aborted
      });

    return () => {
      controller.abort();
    };
  }, [key, waypoints]);

  if (!waypoints || waypoints.length < 2) return [];
  if (resolved && resolved.key === key) return resolved.points;
  return routeCache.get(key) ?? waypoints;
}
