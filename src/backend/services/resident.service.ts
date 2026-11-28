import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];

export type ResidentScheduleItem = Tables['schedules']['Row'] & {
  routeName: string;
};

export type ResidentSnapshot = {
  residence: Tables['residences']['Row'] | null;
  area: Tables['areas']['Row'] | null;
  areas: Tables['areas']['Row'][];
  routes: Tables['routes']['Row'][];
  schedules: ResidentScheduleItem[];
  activeTrips: Tables['collection_trips']['Row'][];
  truckLocations: Tables['truck_locations']['Row'][];
  collectionLogs: Tables['collection_logs']['Row'][];
  announcements: Tables['announcements']['Row'][];
};

export function distanceFromHomeKm(
  residence: Tables['residences']['Row'] | null,
  location: Tables['truck_locations']['Row'],
): number | null {
  if (!residence) return null;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthKm = 6371;
  const dLat = toRad(location.latitude - residence.latitude);
  const dLon = toRad(location.longitude - residence.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(residence.latitude)) * Math.cos(toRad(location.latitude)) * Math.sin(dLon / 2) ** 2;
  return earthKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number | null): string {
  if (km === null) return 'Register home location to calculate';
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  return `${km.toFixed(2)} km away`;
}

export async function fetchResidentSnapshot(client: Client, residentId: string): Promise<ResidentSnapshot> {
  const [residenceRes, areasRes, routesRes, schedulesRes, tripsRes, locationsRes, logsRes, announcementsRes] =
    await Promise.all([
      client.from('residences').select('*').eq('resident_id', residentId).maybeSingle(),
      client.from('areas').select('*').eq('is_active', true).order('name', { ascending: true }),
      client.from('routes').select('*').eq('is_active', true).order('route_name', { ascending: true }),
      client.from('schedules').select('*').order('collection_date', { ascending: true }),
      client.from('collection_trips').select('*').eq('status', 'active'),
      client.from('truck_locations').select('*').order('updated_at', { ascending: false }),
      client.from('collection_logs').select('*').order('collected_at', { ascending: false }).limit(25),
      client.from('announcements').select('*').eq('is_published', true).order('published_at', { ascending: false }).limit(5),
    ]);

  if (residenceRes.error || areasRes.error || schedulesRes.error) throw new Error('Resident data unavailable');

  const residence = residenceRes.data ?? null;
  const areas = areasRes.data ?? [];
  const area = residence ? (areas.find(item => item.id === residence.area_id) ?? null) : null;
  const routes = (routesRes.data ?? []).filter(route => !residence || route.area_id === residence.area_id);
  const routeMap = new Map(routes.map(route => [route.id, route.route_name]));
  const schedules: ResidentScheduleItem[] = (schedulesRes.data ?? []).map(schedule => ({
    ...schedule,
    routeName: routeMap.get(schedule.route_id) ?? 'Collection Route',
  }));
  const collectionLogs = residence
    ? (logsRes.data ?? []).filter(log => log.residence_id === residence.id)
    : [];

  return {
    residence,
    area,
    areas,
    routes,
    schedules,
    activeTrips: tripsRes.data ?? [],
    truckLocations: locationsRes.data ?? [],
    collectionLogs,
    announcements: announcementsRes.data ?? [],
  };
}

export async function deleteResidentLocation(
  client: Client,
  residenceId: string,
): Promise<void> {
  const { error } = await client.from('residences').delete().eq('id', residenceId);
  if (error) throw new Error(`Could not remove location: ${error.message}`);
}

export async function upsertResidentLocation(
  client: Client,
  input: {
    residentId: string;
    residenceId?: string | null;
    areaId: string | null;
    address: string;
    region?: string | null;
    city?: string | null;
    barangay?: string | null;
    latitude: number;
    longitude: number;
  },
): Promise<void> {
  const address = input.address.trim();
  if (!address) throw new Error('Enter your street or barangay address.');
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    throw new Error('Latitude must be between -90 and 90.');
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    throw new Error('Longitude must be between -180 and 180.');
  }

  const region = input.region?.trim() || null;
  const city = input.city?.trim() || null;
  const barangay = input.barangay?.trim() || null;

  if (input.residenceId) {
    const { error } = await client
      .from('residences')
      .update({
        area_id: input.areaId ?? undefined,
        address,
        region,
        city,
        barangay,
        latitude: input.latitude,
        longitude: input.longitude,
      })
      .eq('id', input.residenceId);
    if (error) throw new Error(`Could not update location: ${error.message}`);
    return;
  }

  // Build the row; omit area_id entirely when null so the DB uses its default/null
  // (requires the make_area_id_optional.sql migration to have been run).
  const row: Record<string, unknown> = {
    resident_id: input.residentId,
    address,
    region,
    city,
    barangay,
    latitude: input.latitude,
    longitude: input.longitude,
  };
  if (input.areaId != null) row.area_id = input.areaId;

  const { error } = await (client.from('residences') as unknown as {
    insert: (data: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
  }).insert(row);
  if (error) throw new Error(`Could not register location: ${error.message}`);
}
