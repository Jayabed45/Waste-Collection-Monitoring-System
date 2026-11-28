import type { MapFocus, Position } from '@/admin/components/areaGeometry';

export function placeQuery(region: string, city: string, barangay: string) {
  return [barangay.replace(/\s*\(Pob\.?\)$/i, ''), city.replace(/^City of /i, '').replace(/ \(([^)]+)\)$/, ', $1'), region, 'Philippines'].map(s => s.trim()).filter(Boolean).join(', ');
}

export async function findPlace(query: string, radius: number): Promise<{ focus: MapFocus; label: string } | null> {
  const response = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ph&limit=1&q=' + encodeURIComponent(query), {
    headers: { 'Accept': 'application/json', 'User-Agent': 'WasteCollectionServiceAreaEditor/1.0' },
  });
  if (!response.ok) throw new Error();
  const [place] = await response.json();
  if (place && Number.isFinite(Number(place.lon)) && Number.isFinite(Number(place.lat))) {
    const [south, north, west, east] = (place.boundingbox ?? []).map(Number);
    const lng = Number(place.lon), lat = Number(place.lat);
    const bounds: [Position, Position] = [south, north, west, east].every(Number.isFinite) && north > south && east > west
      ? [[west, south], [east, north]] : [[lng - radius, lat - radius], [lng + radius, lat + radius]];
    const focus = { bounds };
    return { focus, label: place.display_name };
  }
  return null;
}
