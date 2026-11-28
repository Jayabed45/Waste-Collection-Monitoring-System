import type { Database } from '@/backend/database.types';

export type Household = Database['public']['Functions']['admin_city_households']['Returns'][number];
export type Position = [number, number]; // GeoJSON longitude, latitude
export type MapFocus = { bounds: [Position, Position] };
export type Outline = Position[][][];
export type BoundaryMapProps = {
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
