import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];

export type ResidentScheduleItem = Tables['schedules']['Row'] & {
  routeName: string;
  isAssigned: boolean;
  collectorName: string | null;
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

export function estimateArrivalMinutes(distanceKm: number | null, speedMetersPerSecond: number | null): number | null {
  if (distanceKm === null || !Number.isFinite(distanceKm)) return null;
  const movingSpeedKmh = speedMetersPerSecond !== null && speedMetersPerSecond >= 1
    ? Math.min(speedMetersPerSecond * 3.6, 80)
    : 20;
  return Math.max(1, Math.ceil((distanceKm / movingSpeedKmh) * 60));
}

export function nearestTruckLocation(
  residence: Tables['residences']['Row'] | null,
  locations: Tables['truck_locations']['Row'][],
): Tables['truck_locations']['Row'] | null {
  if (locations.length === 0) return null;
  if (!residence) return locations[0];
  return locations.reduce((nearest, current) =>
    distanceFromHomeKm(residence, current)! < distanceFromHomeKm(residence, nearest)! ? current : nearest,
  );
}

export async function fetchResidentSnapshot(client: Client, residentId: string): Promise<ResidentSnapshot> {
  const [residenceRes, areasRes, routesRes, schedulesRes, assignmentsRes, collectorNamesRes, tripsRes, locationsRes, logsRes, announcementsRes] =
    await Promise.all([
      client.from('residences').select('*').eq('resident_id', residentId).maybeSingle(),
      client.from('areas').select('*').eq('is_active', true).order('name', { ascending: true }),
      client.from('routes').select('*').eq('is_active', true).order('route_name', { ascending: true }),
      client.from('schedules').select('*').order('collection_date', { ascending: true }),
      client.from('assignments').select('id,schedule_id'),
      client.rpc('resident_schedule_collectors'),
      client.from('collection_trips').select('*').eq('status', 'active'),
      client.from('truck_locations').select('*').order('updated_at', { ascending: false }),
      client.from('collection_logs').select('*').order('collected_at', { ascending: false }).limit(25),
      client.from('announcements').select('*').eq('is_published', true).order('published_at', { ascending: false }).limit(5),
    ]);

  if (
    residenceRes.error || areasRes.error || routesRes.error || schedulesRes.error ||
    assignmentsRes.error || collectorNamesRes.error || tripsRes.error || locationsRes.error ||
    logsRes.error || announcementsRes.error
  ) {
    const failedQuery = [
      ['registered location', residenceRes.error?.message], ['service areas', areasRes.error?.message],
      ['routes', routesRes.error?.message], ['schedules', schedulesRes.error?.message],
      ['assignments', assignmentsRes.error?.message], ['assigned collector names', collectorNamesRes.error?.message],
      ['active collections', tripsRes.error?.message], ['truck locations', locationsRes.error?.message],
      ['collection history', logsRes.error?.message], ['announcements', announcementsRes.error?.message],
    ].find(([, message]) => message);
    throw new Error(failedQuery ? `Could not load ${failedQuery[0]}: ${failedQuery[1]}` : 'Resident data unavailable.');
  }

  const residence = residenceRes.data ?? null;
  const areas = areasRes.data ?? [];
  const area = residence ? (areas.find(item => item.id === residence.area_id) ?? null) : null;
  const residentBarangays = new Set(
    [residence?.barangay, area?.name]
      .map(name => name?.trim().toLowerCase())
      .filter((name): name is string => Boolean(name)),
  );
  const routes = residence ? (routesRes.data ?? []).filter(route =>
    route.area_id === residence.area_id ||
    (route.barangays ?? []).some(name => residentBarangays.has(name.trim().toLowerCase())),
  ) : [];
  const routeMap = new Map(routes.map(route => [route.id, route.route_name]));
  const schedulesForArea = (schedulesRes.data ?? []).filter(schedule => routeMap.has(schedule.route_id));
  const assignedScheduleIds = new Set((assignmentsRes.data ?? []).map(assignment => assignment.schedule_id));
  const collectorNamesByScheduleId = new Map(
    (collectorNamesRes.data ?? [])
      .map(item => [item.schedule_id, item.collector_names.join(', ')]),
  );
  const schedules: ResidentScheduleItem[] = schedulesForArea.map(schedule => ({
    ...schedule,
    routeName: routeMap.get(schedule.route_id) ?? 'Collection Route',
    isAssigned: assignedScheduleIds.has(schedule.id),
    collectorName: collectorNamesByScheduleId.get(schedule.id) ?? null,
  }));
  const assignmentScheduleMap = new Map((assignmentsRes.data ?? []).map(assignment => [assignment.id, assignment.schedule_id]));
  const scheduleIdsForArea = new Set(schedulesForArea.map(schedule => schedule.id));
  const activeTrips = (tripsRes.data ?? []).filter(trip =>
    scheduleIdsForArea.has(assignmentScheduleMap.get(trip.assignment_id) ?? ''),
  );
  const activeTripIds = new Set(activeTrips.map(trip => trip.id));
  const activeTruckLocations = (locationsRes.data ?? []).filter(location => activeTripIds.has(location.trip_id));
  const collectionLogs = residence
    ? (logsRes.data ?? []).filter(log => log.residence_id === residence.id)
    : [];

  return {
    residence,
    area,
    areas,
    routes,
    schedules,
    activeTrips,
    truckLocations: activeTruckLocations,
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
        area_id: input.areaId,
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

  const { error } = await client.from('residences').insert({
    resident_id: input.residentId,
    area_id: input.areaId,
    address,
    region,
    city,
    barangay,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  if (error) throw new Error(`Could not register location: ${error.message}`);
}
