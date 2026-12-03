import type { SupabaseClient } from '@supabase/supabase-js';
import { isPinnedResidentLocation } from '@/shared/utils/residenceFilters';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];
let lastProximityDeliveryAttempt = 0;

export type CollectorAssignment = Tables['assignments']['Row'] & {
  schedule: Tables['schedules']['Row'] | null;
  route: Tables['routes']['Row'] | null;
  area: Tables['areas']['Row'] | null;
  truck: Tables['trucks']['Row'] | null;
  trip: Tables['collection_trips']['Row'] | null;
};

export type CollectorSnapshot = {
  assignments: CollectorAssignment[];
  trips: Tables['collection_trips']['Row'][];
  logs: Tables['collection_logs']['Row'][];
  truckLocations: Tables['truck_locations']['Row'][];
  residences: Tables['residences']['Row'][];
  announcements: Tables['announcements']['Row'][];
  activeTrip: Tables['collection_trips']['Row'] | null;
  primaryTruck: Tables['trucks']['Row'] | null;
};

export async function fetchCollectorSnapshot(client: Client, collectorId: string): Promise<CollectorSnapshot> {
  const [
    assignmentsRes,
    schedulesRes,
    routesRes,
    areasRes,
    trucksRes,
    tripsRes,
    logsRes,
    locationsRes,
    residencesRes,
    announcementsRes,
  ] = await Promise.all([
    client.from('assignments').select('*').eq('collector_id', collectorId).order('assigned_at', { ascending: false }),
    client.from('schedules').select('*').order('collection_date', { ascending: true }),
    client.from('routes').select('*'),
    client.from('areas').select('*'),
    client.from('trucks').select('*'),
    client.from('collection_trips').select('*').eq('collector_id', collectorId).order('started_at', { ascending: false }),
    client.from('collection_logs').select('*').order('collected_at', { ascending: false }).limit(500),
    client.from('truck_locations').select('*').order('updated_at', { ascending: false }),
    client.from('residences').select('*').order('address', { ascending: true }),
    client.from('announcements').select('*').eq('is_published', true).order('published_at', { ascending: false }).limit(5),
  ]);

  const queryErrors = [
    ['assignments', assignmentsRes.error],
    ['schedules', schedulesRes.error],
    ['routes', routesRes.error],
    ['areas', areasRes.error],
    ['trucks', trucksRes.error],
    ['collection trips', tripsRes.error],
    ['collection logs', logsRes.error],
    ['truck locations', locationsRes.error],
    ['registered residences', residencesRes.error],
    ['announcements', announcementsRes.error],
  ] as const;
  const failedQuery = queryErrors.find(([, error]) => error);
  if (failedQuery) throw new Error(`Could not load ${failedQuery[0]}: ${failedQuery[1]?.message}`);

  const scheduleMap = new Map((schedulesRes.data ?? []).map(row => [row.id, row]));
  const routeMap = new Map((routesRes.data ?? []).map(row => [row.id, row]));
  const areaMap = new Map((areasRes.data ?? []).map(row => [row.id, row]));
  const truckMap = new Map((trucksRes.data ?? []).map(row => [row.id, row]));
  const trips = tripsRes.data ?? [];
  const tripByAssignment = new Map(trips.map(row => [row.assignment_id, row]));

  const assignments: CollectorAssignment[] = (assignmentsRes.data ?? []).map(item => {
    const schedule = scheduleMap.get(item.schedule_id) ?? null;
    const route = schedule ? (routeMap.get(schedule.route_id) ?? null) : null;
    const area = route ? (areaMap.get(route.area_id) ?? null) : null;
    const truck = truckMap.get(item.truck_id) ?? null;
    const trip = tripByAssignment.get(item.id) ?? null;
    return { ...item, schedule, route, area, truck, trip };
  });

  const activeTrip = trips.find(trip => trip.status === 'active' || trip.status === 'paused') ?? null;
  const primaryTruck =
    (activeTrip ? truckMap.get(activeTrip.truck_id) : undefined) ??
    assignments.find(item => item.truck)?.truck ??
    null;

  const pinnedResidences = (residencesRes.data ?? []).filter(isPinnedResidentLocation);

  return {
    assignments,
    trips,
    logs: logsRes.data ?? [],
    truckLocations: locationsRes.data ?? [],
    residences: pinnedResidences,
    announcements: announcementsRes.data ?? [],
    activeTrip,
    primaryTruck,
  };
}

export async function startCollectionTrip(
  client: Client,
  input: { assignmentId: string; collectorId: string; truckId: string },
): Promise<Tables['collection_trips']['Row']> {
  const { data, error } = await client
    .from('collection_trips')
    .insert({
      assignment_id: input.assignmentId,
      collector_id: input.collectorId,
      truck_id: input.truckId,
      status: 'active',
    })
    .select('*')
    .single();
  if (error || !data) {
    const msg = error?.message ?? '';
    if (msg.includes('collection_trips_assignment_id_key')) {
      throw new Error('This assignment already has a trip recorded.');
    }
    if (msg.includes('one_open_trip')) {
      throw new Error('Another trip is already active or paused for this truck or collector.');
    }
    if (msg.toLowerCase().includes('row-level security') || msg.toLowerCase().includes('permission')) {
      throw new Error(`Database permission error: ${msg}`);
    }
    throw new Error(msg || 'Could not start collection trip.');
  }

  const { error: pushError } = await client.functions.invoke('deliver-resident-notifications', {
    body: { tripId: data.id },
  });
  if (pushError) console.warn('Trip started, but resident push delivery could not be started:', pushError.message);
  void client.functions.invoke('deliver-user-notifications', { body: { tripId: data.id } })
    .then(({ error: adminPushError }) => {
      if (adminPushError) console.warn('Trip started, but admin push delivery could not be started:', adminPushError.message);
    })
    .catch(error => console.warn('Trip started, but admin push delivery could not be started:', error));

  return data;
}

export async function updateCollectionTripStatus(
  client: Client,
  tripId: string,
  status: 'active' | 'paused' | 'completed',
): Promise<Tables['collection_trips']['Row']> {
  const { data, error } = await client
    .from('collection_trips')
    .update({
      status,
      ended_at: status === 'completed' ? new Date().toISOString() : null,
    })
    .eq('id', tripId)
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not update collection trip.');
  if (status === 'completed') {
    void client.functions.invoke('deliver-user-notifications', { body: { tripId } })
      .then(({ error: pushError }) => {
        if (pushError) console.warn('Trip completed, but admin push delivery could not be started:', pushError.message);
      })
      .catch(error => console.warn('Trip completed, but admin push delivery could not be started:', error));
  }
  return data;
}

export async function publishTruckLocation(
  client: Client,
  input: {
    truckId: string;
    tripId: string;
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    speed?: number | null;
    heading?: number | null;
  },
): Promise<Tables['truck_locations']['Row']> {
  // Clamp telemetry fields to match DB check constraints (accuracy 0..100, speed >= 0, heading 0..359.99)
  const rawAcc = input.accuracy ?? 10;
  const accuracy = Number.isFinite(rawAcc) ? Math.min(100, Math.max(0, rawAcc)) : 10;
  const speed = input.speed != null && Number.isFinite(input.speed) && input.speed >= 0 ? input.speed : null;
  const heading =
    input.heading != null && Number.isFinite(input.heading) && input.heading >= 0 && input.heading < 360
      ? input.heading
      : null;

  const { data, error } = await client
    .from('truck_locations')
    .upsert(
      {
        truck_id: input.truckId,
        trip_id: input.tripId,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracy,
        speed,
        heading,
      },
      { onConflict: 'truck_id' },
    )
    .select('*')
    .single();
  if (error || !data) {
    const message = error?.message ?? '';
    if (/inactive trip or invalid sample timestamp/i.test(message)) {
      throw new Error(
        'The connected Supabase database still has the old GPS validation trigger. Apply migrations 20261130000200 and 20261130000300 to this project, then restart the collection trip.',
      );
    }
    throw new Error(message || 'Could not update live truck location.');
  }

  if (Date.now() - lastProximityDeliveryAttempt >= 15_000) {
    lastProximityDeliveryAttempt = Date.now();
    void client.functions.invoke('deliver-proximity-notices', { body: { tripId: input.tripId } })
      .then(({ error: deliveryError }) => {
        if (deliveryError) console.warn('Resident proximity push delivery failed:', deliveryError.message);
      })
      .catch(error => console.warn('Resident proximity push delivery failed:', error));
  }
  return data;
}

export async function recordStopLog(
  client: Client,
  input: {
    tripId: string;
    residenceId: string;
    status: Database['public']['Enums']['log_status'];
    remarks?: string;
  },
): Promise<Tables['collection_logs']['Row']> {
  const { data: residence } = await client
    .from('residences')
    .select('address')
    .eq('id', input.residenceId)
    .maybeSingle();
  const { data, error } = await client
    .from('collection_logs')
    .upsert(
      {
        trip_id: input.tripId,
        residence_id: input.residenceId,
        residence_address: residence?.address ?? null,
        status: input.status,
        remarks: input.remarks?.trim() || null,
        collected_at: new Date().toISOString(),
      },
      { onConflict: 'trip_id,residence_id' },
    )
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not record collection stop.');
  if (input.status === 'missed' || input.status === 'skipped') {
    void client.functions.invoke('deliver-user-notifications', { body: { tripId: input.tripId } })
      .then(({ error: pushError }) => {
        if (pushError) console.warn('Stop outcome saved, but admin push delivery could not be started:', pushError.message);
      })
      .catch(error => console.warn('Stop outcome saved, but admin push delivery could not be started:', error));
  }
  return data;
}
