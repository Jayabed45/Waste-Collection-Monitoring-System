import type { Database } from '@/backend/database.types';

export type Household = Database['public']['Functions']['admin_city_households']['Returns'][number];
export type Position = [number, number]; // GeoJSON longitude, latitude
export type MapFocus = { bounds: [Position, Position] };
export type Outline = Position[][][];

export function boundsForPoints(points: Position[], padding = 0.002): MapFocus | null {
  if (!points.length) return null;
  let west = 180, south = 90, east = -180, north = -90;
  for (const [longitude, latitude] of points) {
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }
  if (west > east || south > north) return null;
  const longitudePadding = Math.max(padding, (east - west) * 0.12);
  const latitudePadding = Math.max(padding, (north - south) * 0.12);
  return { bounds: [[west - longitudePadding, south - latitudePadding], [east + longitudePadding, north + latitudePadding]] };
}
export type BoundaryMapProps = {
  areaPoint?: Position | null;
  pickupPoint?: Position | null;
  startPoint?: Position | null;
  routePath?: Position[];
  routeHead?: Position | null;
  households?: Household[];
  onHousehold?: (id: string) => void;
  outline: Outline;
  outlines?: Outline[];
  draft: Position[] | null;
  focus: MapFocus | null;
  onPoint: (position: Position) => void;
};

export function displayedOutline({ outline, outlines, draft }: BoundaryMapProps): Outline {
  if (draft !== null) return draft.length >= 3 ? [[draft]] : [];
  if (outlines && outlines.length > 0) return outlines.flat();
  return outline;
}
