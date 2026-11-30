export type PinnedResidenceLike = {
  id: string;
  resident_id: string;
  area_id: string | null;
  address?: string;
  city?: string | null;
  barangay?: string | null;
  latitude: number;
  longitude: number;
};

/**
 * Returns true only when a residence row belongs to a registered resident
 * and has a valid pinned map coordinate (non-zero, finite lat/lng).
 */
export function isPinnedResidentLocation<T extends PinnedResidenceLike>(res: T): boolean {
  if (!res.resident_id) return false;
  if (!Number.isFinite(res.latitude) || !Number.isFinite(res.longitude)) return false;
  if (res.latitude < -90 || res.latitude > 90 || res.longitude < -180 || res.longitude > 180) {
    return false;
  }
  return !(res.latitude === 0 && res.longitude === 0);
}

/**
 * Filters residences to only pinned locations registered by residents
 * within the specified service area / barangay list.
 */
export function filterRouteResidences<T extends PinnedResidenceLike>(
  residences: T[],
  scope: { areaId?: string | null; areaName?: string | null; barangays?: string[] | null },
): T[] {
  const barangaySet = new Set<string>();
  if (scope.areaName?.trim()) barangaySet.add(scope.areaName.trim().toLowerCase());
  for (const b of scope.barangays ?? []) {
    if (b?.trim()) barangaySet.add(b.trim().toLowerCase());
  }

  return residences.filter(res => {
    if (!isPinnedResidentLocation(res)) return false;
    if (scope.areaId && res.area_id === scope.areaId) return true;
    const label = (res.barangay?.trim() || res.city?.trim() || res.address?.trim() || '').toLowerCase();
    return Boolean(label && barangaySet.has(label));
  });
}

export type LatLngPoint = { latitude: number; longitude: number };

/**
 * Builds an ordered route path from an optional starting truck position
 * through pinned residence stops using nearest-neighbor ordering.
 */
export function buildTrackingRoutePath(
  trucks: LatLngPoint[],
  stops: LatLngPoint[],
): LatLngPoint[] {
  if (trucks.length === 0 && stops.length < 2) return [];
  const start = trucks[0] ?? stops[0];
  const remaining = (trucks.length > 0 ? stops : stops.slice(1)).map(p => ({
    latitude: p.latitude,
    longitude: p.longitude,
  }));
  const ordered: LatLngPoint[] = [{ latitude: start.latitude, longitude: start.longitude }];
  while (remaining.length > 0) {
    const current = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dLat = current.latitude - remaining[i].latitude;
      const dLng = current.longitude - remaining[i].longitude;
      const d = dLat * dLat + dLng * dLng;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered.length >= 2 ? ordered : [];
}
