import type { SupabaseClient } from '@supabase/supabase-js';
import { isPinnedResidentLocation } from '@/shared/utils/residenceFilters';
import { philippinesDateISO } from '@/shared/utils/philippinesTime';
import {
  createCollectorAccount,
  approveAccountAndNotify,
  provisionAccount,
  type AccountApprovalResult,
  type CreatedCollectorCredentials,
  type Profile,
  type Role,
} from '../auth/auth.service';
import type { Database } from '../database.types';

type Client = SupabaseClient<Database>;
type Tables = Database['public']['Tables'];

// ─── Phase 1 Collector management ────────────────────────────────────────────

export type CollectorProfile = {
  id: string;
  full_name: string;
  phone_number: string | null;
  status: Database['public']['Enums']['account_status'];
  created_at: string;
};

export async function fetchCollectors(client: Client): Promise<CollectorProfile[]> {
  const { data, error } = await client
    .from('profiles')
    .select('id,full_name,phone_number,status,created_at')
    .eq('role', 'collector')
    .order('full_name', { ascending: true });
  if (error) throw new Error(`Could not load collectors: ${error.message}`);
  return (data ?? []) as CollectorProfile[];
}

export async function updateCollectorStatus(
  client: Client,
  input: { userId: string; status: Database['public']['Enums']['account_status'] },
): Promise<void> {
  await provisionAccount(client, input.userId, 'collector', input.status);
}

export async function inviteCollectorByEmail(
  client: Client,
  input: { fullName: string; email: string; password?: string },
): Promise<CreatedCollectorCredentials> {
  return createCollectorAccount(client, input);
}

export async function demoteCollector(client: Client, userId: string): Promise<void> {
  await provisionAccount(client, userId, 'resident', 'inactive');
}

// ─── Phase 1 Truck management ─────────────────────────────────────────────────

export type TruckRow = Tables['trucks']['Row'];
export type TruckInput = { truck_number: string; plate_number: string; capacity_kg: number };

export async function fetchTrucks(client: Client): Promise<TruckRow[]> {
  const { data, error } = await client
    .from('trucks')
    .select('*')
    .order('truck_number', { ascending: true });
  if (error) throw new Error(`Could not load trucks: ${error.message}`);
  return data ?? [];
}

export async function createTruck(client: Client, input: TruckInput): Promise<void> {
  const { error } = await client.from('trucks').insert({
    truck_number: input.truck_number.trim(),
    plate_number: input.plate_number.trim(),
    capacity_kg: input.capacity_kg,
  });
  if (error) throw new Error(error.message ?? 'Could not create truck.');
}

export async function updateTruck(
  client: Client,
  input: {
    truckId: string;
    truck_number: string;
    plate_number: string;
    capacity_kg: number;
    status: Database['public']['Enums']['truck_status'];
  },
): Promise<void> {
  const { error } = await client
    .from('trucks')
    .update({
      truck_number: input.truck_number.trim(),
      plate_number: input.plate_number.trim(),
      capacity_kg: input.capacity_kg,
      status: input.status,
    })
    .eq('id', input.truckId);
  if (error) throw new Error(error.message ?? 'Could not update truck.');
}

export async function updateTruckStatus(
  client: Client,
  input: { truckId: string; status: Database['public']['Enums']['truck_status'] },
): Promise<void> {
  const { error } = await client
    .from('trucks')
    .update({ status: input.status })
    .eq('id', input.truckId);
  if (error) throw new Error('Could not update truck status.');
}

export async function deleteTruck(client: Client, truckId: string): Promise<void> {
  const { error } = await client.from('trucks').delete().eq('id', truckId);
  if (error) throw new Error('Could not delete truck.');
}

// ─── Phase 1 Barangay / Area management ──────────────────────────────────────

export type AreaRow = Omit<Tables['areas']['Row'], 'boundary'> & {
  outline: { type: 'MultiPolygon'; coordinates: [number, number][][][] };
};
export type AreaInput = {
  name: string; city: string; province: string; locality: string; description?: string;
  boundary?: AreaRow['outline'];
  center_latitude?: number | null;
  center_longitude?: number | null;
  created_by?: string | null;
};

export async function fetchAreas(client: Client): Promise<AreaRow[]> {
  const { data, error } = await client.from('areas')
    .select('id,name,city,province,locality,description,center_latitude,center_longitude,created_by,is_active,created_at,outline:area_outline')
    .order('name').order('city').overrideTypes<AreaRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data ?? [];
}

function areaDetails(input: AreaInput) {
  return {
    name: input.name.trim(), city: input.city.trim(), province: input.province.trim() || null,
    locality: input.locality.trim() || null, description: input.description?.trim() || null,
    center_latitude: input.center_latitude ?? null,
    center_longitude: input.center_longitude ?? null,
  };
}

export async function createArea(client: Client, input: AreaInput): Promise<void> {
  const { error } = await client.from('areas').insert({
    ...areaDetails(input),
    boundary: input.boundary ?? null,
    ...(input.created_by ? { created_by: input.created_by } : {}),
  });
  if (error) throw new Error(error.message);
}

export async function updateArea(client: Client, input: AreaInput & { areaId: string; is_active: boolean }): Promise<void> {
  const { error } = await client.from('areas').update({
    ...areaDetails(input), is_active: input.is_active,
    ...(input.boundary ? { boundary: input.boundary } : {}),
  }).eq('id', input.areaId);
  if (error) throw new Error(error.message);
}

export async function deleteArea(client: Client, areaId: string): Promise<void> {
  const { error } = await client.from('areas').delete().eq('id', areaId);
  if (error) throw new Error('Could not delete area. Remove its routes and residences first.');
}

export async function toggleAreaActive(
  client: Client,
  input: { areaId: string; isActive: boolean },
): Promise<void> {
  const { error } = await client
    .from('areas')
    .update({ is_active: input.isActive })
    .eq('id', input.areaId);
  if (error) throw new Error('Could not update service area.');
}

// ─── Phase 1 Route management ─────────────────────────────────────────────────

export type RouteGeoJSON = { type: 'LineString'; coordinates: [number, number][] };
export type RouteRow = Tables['routes']['Row'];
export type RouteInput = {
  route_name: string;
  area_id: string;
  created_by?: string | null;
  barangays?: string[];
  route_path?: RouteGeoJSON | null;
};
export type RouteWithArea = RouteRow & { areaName: string; scheduleCount: number; geojson?: RouteGeoJSON | null };

export async function fetchRoutes(client: Client): Promise<RouteWithArea[]> {
  const [routesWithGeo, areasRes, schedulesRes] = await Promise.all([
    client.from('routes').select('*, geojson:route_geojson').order('route_name', { ascending: true }),
    client.from('areas').select('id,name'),
    client.from('schedules').select('route_id'),
  ]);
  let rows = routesWithGeo.data as (RouteRow & { geojson?: RouteGeoJSON | null })[] | null;
  if (routesWithGeo.error) {
    const fallback = await client.from('routes').select('*').order('route_name', { ascending: true });
    if (fallback.error) throw new Error('Could not load routes.');
    rows = fallback.data;
  }
  if (areasRes.error) throw new Error(`Could not load route service areas: ${areasRes.error.message}`);
  if (schedulesRes.error) throw new Error(`Could not check route schedules: ${schedulesRes.error.message}`);
  const areaMap = new Map((areasRes.data ?? []).map(a => [a.id, a.name]));
  const scheduleCounts = new Map<string, number>();
  for (const schedule of schedulesRes.data ?? []) {
    scheduleCounts.set(schedule.route_id, (scheduleCounts.get(schedule.route_id) ?? 0) + 1);
  }
  return (rows ?? []).map(r => ({
    ...r,
    areaName: areaMap.get(r.area_id) ?? 'Unknown',
    scheduleCount: scheduleCounts.get(r.id) ?? 0,
  }));
}

export async function createRoute(client: Client, input: RouteInput): Promise<void> {
  const payload: Tables['routes']['Insert'] = {
    route_name: input.route_name.trim(),
    area_id: input.area_id,
    ...(input.created_by ? { created_by: input.created_by } : {}),
    ...(input.barangays ? { barangays: input.barangays } : {}),
    ...(input.route_path !== undefined ? { route_path: input.route_path } : {}),
  };
  const { error } = await client.from('routes').insert(payload);
  if (error) throw new Error(error.message ?? 'Could not create route.');
}

export async function updateRoute(
  client: Client,
  input: {
    routeId: string;
    route_name: string;
    area_id: string;
    is_active: boolean;
    barangays?: string[];
    route_path?: RouteGeoJSON | null;
  },
): Promise<void> {
  const payload: Tables['routes']['Update'] = {
    route_name: input.route_name.trim(),
    area_id: input.area_id,
    is_active: input.is_active,
    ...(input.barangays !== undefined ? { barangays: input.barangays } : {}),
    ...(input.route_path !== undefined ? { route_path: input.route_path } : {}),
  };
  const { error } = await client
    .from('routes')
    .update(payload)
    .eq('id', input.routeId);
  if (error) throw new Error(error.message ?? 'Could not update route.');
}

export async function toggleRouteActive(
  client: Client,
  input: { routeId: string; isActive: boolean },
): Promise<void> {
  const { error } = await client
    .from('routes')
    .update({ is_active: input.isActive })
    .eq('id', input.routeId);
  if (error) throw new Error('Could not update route.');
}

export async function deleteRoute(client: Client, routeId: string): Promise<void> {
  const { count, error: countError } = await client
    .from('schedules')
    .select('id', { count: 'exact', head: true })
    .eq('route_id', routeId);
  if (countError) throw new Error('Could not check whether this route has schedules.');
  if ((count ?? 0) > 0) {
    throw new Error('This route has schedules and collection history. Deactivate it to archive it; its schedules are retained.');
  }
  const { error } = await client.from('routes').delete().eq('id', routeId);
  if (error) throw new Error(error.message || 'Could not delete route.');
}

// ─── Phase 1 Schedule management ─────────────────────────────────────────────

export type ScheduleInput = {
  route_id: string;
  collection_date: string; // 'YYYY-MM-DD'
  start_time: string;      // 'HH:MM'
  end_time: string;        // 'HH:MM'
  created_by: string;
};

export async function createSchedule(client: Client, input: ScheduleInput): Promise<string> {
  const { data, error } = await client.from('schedules').insert({
    route_id: input.route_id,
    collection_date: input.collection_date,
    start_time: input.start_time,
    end_time: input.end_time,
    waste_type: 'Unspecified',
    created_by: input.created_by,
  }).select('id').single();
  if (error?.code === '23505' || error?.message?.includes('schedules_one_scheduled_slot')) {
    throw new Error('A schedule already exists for this route, date, and start time. Refresh the schedule list and choose another time.');
  }
  if (error || !data) throw new Error(error?.message ?? 'Could not create schedule.');

  const { error: pushError } = await client.functions.invoke('deliver-resident-notifications', {
    body: { scheduleId: data.id },
  });
  if (pushError) console.warn('Schedule saved, but resident push delivery could not be started:', pushError.message);

  return data.id;
}

export async function updateSchedule(
  client: Client,
  input: {
    scheduleId: string;
    route_id: string;
    collection_date: string;
    start_time: string;
    end_time: string;
    status: Database['public']['Enums']['schedule_status'];
  },
): Promise<void> {
  const { error } = await client
    .from('schedules')
    .update({
      route_id: input.route_id,
      collection_date: input.collection_date,
      start_time: input.start_time,
      end_time: input.end_time,
      status: input.status,
    })
    .eq('id', input.scheduleId);
  if (error) throw new Error(error.message ?? 'Could not update schedule.');
}

export async function updateScheduleStatus(
  client: Client,
  input: { scheduleId: string; status: Database['public']['Enums']['schedule_status'] },
): Promise<void> {
  const { error } = await client
    .from('schedules')
    .update({ status: input.status })
    .eq('id', input.scheduleId);
  if (error) throw new Error('Could not update schedule status.');
}

export async function deleteSchedule(client: Client, scheduleId: string): Promise<void> {
  const { error } = await client.from('schedules').delete().eq('id', scheduleId);
  if (error) throw new Error('Could not delete schedule. Remove assignments first.');
}

// ─── Phase 1 Assignment management ───────────────────────────────────────────

export type AssignmentRow = Tables['assignments']['Row'];
export type AssignmentInput = {
  collector_id: string;
  truck_id: string;
  schedule_id: string;
  assigned_by: string;
};
export type AssignmentFull = AssignmentRow & {
  collectorName: string;
  truckNumber: string;
  routeName: string;
  collectionDate: string;
  startTime: string;
  endTime: string;
  scheduleStatus: Database['public']['Enums']['schedule_status'];
  tripStatus: Database['public']['Enums']['trip_status'] | null;
};

export async function fetchAssignments(client: Client): Promise<AssignmentFull[]> {
  const [assignRes, schedulesRes, routesRes, trucksRes, profilesRes, tripsRes] = await Promise.all([
    client.from('assignments').select('*').order('assigned_at', { ascending: false }).limit(50),
    client.from('schedules').select('id,route_id,collection_date,start_time,end_time,status'),
    client.from('routes').select('id,route_name'),
    client.from('trucks').select('id,truck_number'),
    client.from('profiles').select('id,full_name').eq('role', 'collector'),
    client.from('collection_trips').select('assignment_id,status'),
  ]);
  const queryError = assignRes.error || schedulesRes.error || routesRes.error || trucksRes.error || profilesRes.error || tripsRes.error;
  if (queryError) throw new Error(`Could not load assignments: ${queryError.message}`);
  const schedMap = new Map((schedulesRes.data ?? []).map(s => [s.id, s]));
  const routeMap = new Map((routesRes.data ?? []).map(r => [r.id, r.route_name]));
  const truckMap = new Map((trucksRes.data ?? []).map(t => [t.id, t.truck_number]));
  const profileMap = new Map((profilesRes.data ?? []).map(p => [p.id, p.full_name]));
  const tripMap = new Map((tripsRes.data ?? []).map(t => [t.assignment_id, t.status]));

  return (assignRes.data ?? []).map(a => {
    const sched = schedMap.get(a.schedule_id);
    return {
      ...a,
      collectorName: profileMap.get(a.collector_id) ?? 'Collector',
      truckNumber: truckMap.get(a.truck_id) ?? 'Truck',
      routeName: sched ? (routeMap.get(sched.route_id) ?? 'Route') : 'Route',
      collectionDate: sched?.collection_date ?? '—',
      startTime: sched?.start_time?.slice(0, 5) ?? '',
      endTime: sched?.end_time?.slice(0, 5) ?? '',
      scheduleStatus: sched?.status ?? 'scheduled',
      tripStatus: tripMap.get(a.id) ?? null,
    };
  });
}

export async function createAssignment(client: Client, input: AssignmentInput): Promise<void> {
  const { data, error } = await client.from('assignments').insert({
    collector_id: input.collector_id,
    truck_id: input.truck_id,
    schedule_id: input.schedule_id,
    assigned_by: input.assigned_by,
  }).select('id').single();
  if (error || !data) throw new Error(error?.message ?? 'Could not create assignment. Check for conflicts.');
  void client.functions.invoke('deliver-user-notifications', { body: { assignmentId: data.id } })
    .then(({ error: pushError }) => {
      if (pushError) console.warn('Assignment saved, but collector push delivery could not be started:', pushError.message);
    })
    .catch(error => console.warn('Assignment saved, but collector push delivery could not be started:', error));
}

export async function updateAssignment(
  client: Client,
  input: {
    assignmentId: string;
    collector_id: string;
    truck_id: string;
    schedule_id: string;
    assigned_by: string;
  },
): Promise<void> {
  const { data, error } = await client
    .from('assignments')
    .update({
      collector_id: input.collector_id,
      truck_id: input.truck_id,
      schedule_id: input.schedule_id,
      assigned_by: input.assigned_by,
    })
    .eq('id', input.assignmentId)
    .select('id')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Could not update assignment. Check for conflicts.');
  void client.functions.invoke('deliver-user-notifications', { body: { assignmentId: data.id } })
    .then(({ error: pushError }) => {
      if (pushError) console.warn('Assignment updated, but collector push delivery could not be started:', pushError.message);
    })
    .catch(error => console.warn('Assignment updated, but collector push delivery could not be started:', error));
}

export async function deleteAssignment(client: Client, assignmentId: string): Promise<void> {
  const { error: rpcError } = await client.rpc('admin_delete_assignment' as never, {
    target_id: assignmentId,
  } as never);
  if (!rpcError) return;

  const { error } = await client.from('assignments').delete().eq('id', assignmentId);
  if (error) throw new Error(error.message || 'Could not remove assignment.');
}

export type DashboardTotals = Record<'today' | 'residents' | 'routes' | 'active', number>;

export type TodayProgress = {
  completed: number;
  inProgress: number;
  pending: number;
};

export type AdminScheduleRow = Tables['schedules']['Row'] & {
  routeName: string;
  areaName: string;
};

export type AdminPendingScheduleReport = AdminScheduleRow & {
  collectorName: string | null;
};

export type AdminTruckLive = Tables['truck_locations']['Row'] & {
  truckNumber: string;
  plateNumber: string;
  routeId: string | null;
  routeName: string;
  collectorName: string;
};

export type AdminReportItem = Tables['reports']['Row'] & {
  reporterName: string;
  reporterRole: Role | null;
};

export type AdminCollectionLog = Tables['collection_logs']['Row'] & {
  residenceAddress: string | null;
  collectorName: string;
  routeName: string;
  areaName: string;
};

export type AdminCompletedTripReport = {
  id: string;
  scheduleId: string;
  started_at: string;
  ended_at: string | null;
  collectorName: string;
  truckNumber: string;
  routeName: string;
  areaName: string;
  collectedCount: number;
  missedCount: number;
  skippedCount: number;
};

export type AdminResidenceItem = Tables['residences']['Row'] & {
  residentName: string;
  areaName: string;
};

export type AdminOperations = {
  todayProgress: TodayProgress;
  schedules: AdminScheduleRow[];
  liveTrucks: AdminTruckLive[];
  profiles: Profile[];
  residences: AdminResidenceItem[];
  areas: Tables['areas']['Row'][];
  reports: AdminReportItem[];
  collectionLogs: AdminCollectionLog[];
  completedTrips: AdminCompletedTripReport[];
  pendingSchedules: AdminPendingScheduleReport[];
};

export async function fetchDashboardTotals(client: Client): Promise<DashboardTotals> {
  const [totalsRes, routesRes, areasRes, residencesRes] = await Promise.all([
    client.rpc('dashboard_totals').single<DashboardTotals>(),
    client.from('routes').select('id,area_id,is_active'),
    client.from('areas').select('id,is_active'),
    client.from('residences').select('area_id,latitude,longitude'),
  ]);
  if (totalsRes.error || !totalsRes.data || routesRes.error || areasRes.error || residencesRes.error) {
    throw new Error('Totals unavailable');
  }

  const activeAreaIds = new Set((areasRes.data ?? []).filter(area => area.is_active).map(area => area.id));
  const areasWithPinnedResidents = new Set(
    (residencesRes.data ?? [])
      .filter(residence => Number.isFinite(residence.latitude) && Number.isFinite(residence.longitude) &&
        !(residence.latitude === 0 && residence.longitude === 0))
      .map(residence => residence.area_id),
  );
  const routes = (routesRes.data ?? []).filter(route =>
    route.is_active && activeAreaIds.has(route.area_id) && areasWithPinnedResidents.has(route.area_id),
  ).length;

  return { ...totalsRes.data, routes };
}

export async function fetchAdminOperations(client: Client): Promise<AdminOperations> {
  const [schedulesRes, routesRes, areasRes, assignmentsRes, tripsRes, locationsRes, trucksRes, profilesRes, residencesRes, reportsRes, collectionLogsRes] =
    await Promise.all([
      client.from('schedules').select('*').order('collection_date', { ascending: true }),
      client.from('routes').select('*').order('route_name', { ascending: true }),
      client.from('areas').select('*').order('name', { ascending: true }),
      client.from('assignments').select('id,schedule_id,collector_id'),
      client.from('collection_trips').select('*').order('started_at', { ascending: false }),
      client.from('truck_locations').select('*').order('updated_at', { ascending: false }),
      client.from('trucks').select('*'),
      client.from('profiles').select('*').order('created_at', { ascending: false }),
      client.from('residences').select('*').order('created_at', { ascending: false }),
      client.from('reports').select('*').order('created_at', { ascending: false }).limit(30),
      client.from('collection_logs').select('*').order('collected_at', { ascending: false }),
    ]);

  const failedQuery = [
    ['schedules', schedulesRes.error?.message], ['routes', routesRes.error?.message],
    ['service areas', areasRes.error?.message], ['assignments', assignmentsRes.error?.message],
    ['collection trips', tripsRes.error?.message], ['truck locations', locationsRes.error?.message],
    ['trucks', trucksRes.error?.message], ['profiles', profilesRes.error?.message],
    ['registered residences', residencesRes.error?.message], ['resident reports', reportsRes.error?.message],
    ['collection logs', collectionLogsRes.error?.message],
  ].find(([, message]) => message);
  if (failedQuery) throw new Error(`Could not load ${failedQuery[0]}: ${failedQuery[1]}`);

  const areaMap = new Map((areasRes.data ?? []).map(a => [a.id, a.name]));
  const routeMap = new Map((routesRes.data ?? []).map(r => [r.id, r]));
  const assignmentMap = new Map((assignmentsRes.data ?? []).map(assignment => [assignment.id, assignment]));
  const truckMap = new Map((trucksRes.data ?? []).map(t => [t.id, t]));
  const profiles = profilesRes.data ?? [];
  const profileMap = new Map(profiles.map(p => [p.id, p]));

  const trips = tripsRes.data ?? [];
  const todayIso = philippinesDateISO();
  const schedulesRaw = schedulesRes.data ?? [];
  const loadedScheduleIds = new Set(schedulesRaw.map(schedule => schedule.id));
  const tripScheduleIds = [...new Set(trips
    .map(trip => assignmentMap.get(trip.assignment_id)?.schedule_id)
    .filter((id): id is string => Boolean(id)))];
  const missingScheduleIds = tripScheduleIds.filter(id => !loadedScheduleIds.has(id));
  const archivedSchedulesRes = missingScheduleIds.length > 0
    ? await client.from('schedules').select('*').in('id', missingScheduleIds)
    : { data: [], error: null };
  if (archivedSchedulesRes.error) throw new Error('Completed collection reports unavailable');
  const scheduleMap = new Map([...schedulesRaw, ...(archivedSchedulesRes.data ?? [])].map(schedule => [schedule.id, schedule]));
  const todaysSchedules = schedulesRaw.filter(s => s.collection_date === todayIso);
  const completedScheduleIds = new Set(trips
    .filter(trip => trip.status === 'completed')
    .map(trip => assignmentMap.get(trip.assignment_id)?.schedule_id)
    .filter((id): id is string => Boolean(id)));
  const inProgressScheduleIds = new Set(trips
    .filter(trip => trip.status === 'active' || trip.status === 'paused')
    .map(trip => assignmentMap.get(trip.assignment_id)?.schedule_id)
    .filter((id): id is string => Boolean(id)));
  const completed = todaysSchedules.filter(schedule =>
    schedule.status === 'completed' || completedScheduleIds.has(schedule.id),
  ).length;
  const inProgress = todaysSchedules.filter(schedule =>
    schedule.status === 'scheduled' && inProgressScheduleIds.has(schedule.id),
  ).length;
  const pending = todaysSchedules.filter(schedule =>
    schedule.status === 'scheduled' && !completedScheduleIds.has(schedule.id) && !inProgressScheduleIds.has(schedule.id),
  ).length;

  const schedules: AdminScheduleRow[] = schedulesRaw.map(item => {
    const route = routeMap.get(item.route_id);
    return {
      ...item,
      routeName: route?.route_name ?? 'Route',
      areaName: route ? (areaMap.get(route.area_id) ?? 'Service Area') : 'Service Area',
    };
  });

  const activeTripIds = new Set(
    trips.filter(t => t.status === 'active' || t.status === 'paused').map(t => t.id),
  );
  const tripById = new Map(trips.map(trip => [trip.id, trip]));
  const liveTrucks: AdminTruckLive[] = (locationsRes.data ?? [])
    .filter(loc => activeTripIds.has(loc.trip_id))
    .map(loc => {
      const truck = truckMap.get(loc.truck_id);
      const trip = tripById.get(loc.trip_id);
      const assignment = trip ? assignmentMap.get(trip.assignment_id) : undefined;
      const schedule = assignment ? scheduleMap.get(assignment.schedule_id) : undefined;
      const route = schedule ? routeMap.get(schedule.route_id) : undefined;
      return {
        ...loc,
        routeId: route?.id ?? null,
        routeName: route?.route_name ?? 'Collection Route',
        collectorName: trip ? profileMap.get(trip.collector_id)?.full_name || 'Collector' : 'Collector',
        truckNumber: truck?.truck_number ?? 'Truck',
        plateNumber: truck?.plate_number ?? '—',
      };
    });

  const residences: AdminResidenceItem[] = (residencesRes.data ?? []).map(res => ({
    ...res,
    residentName: profileMap.get(res.resident_id)?.full_name || 'Resident',
    areaName: areaMap.get(res.area_id ?? '') ?? 'Service Area',
  }));

  const residenceAddressById = new Map(residences.map(residence => [residence.id, residence.address]));
  const tripMap = new Map(trips.map(trip => [trip.id, trip]));
  const collectionLogs: AdminCollectionLog[] = (collectionLogsRes.data ?? []).map(log => {
    const trip = tripMap.get(log.trip_id);
    const assignment = trip ? assignmentMap.get(trip.assignment_id) : undefined;
    const schedule = assignment ? scheduleMap.get(assignment.schedule_id) : undefined;
    const route = schedule ? routeMap.get(schedule.route_id) : undefined;
    return {
      ...log,
      residenceAddress: log.residence_address ??
        (log.residence_id ? residenceAddressById.get(log.residence_id) ?? null : null),
      collectorName: trip ? profileMap.get(trip.collector_id)?.full_name || 'Collector' : 'Collector',
      routeName: route?.route_name ?? 'Collection Route',
      areaName: route ? areaMap.get(route.area_id) ?? 'Service Area' : 'Service Area',
    };
  });

  const reports: AdminReportItem[] = (reportsRes.data ?? []).map(rep => {
    const reporter = profileMap.get(rep.reported_by);
    return {
      ...rep,
      reporterName: reporter?.full_name || 'User',
      reporterRole: reporter?.role ?? null,
    };
  });

  const completedTripRows = trips.filter(trip => trip.status === 'completed');
  const completedTripIds = completedTripRows.map(trip => trip.id);
  const completedLogsRes = completedTripIds.length > 0
    ? await client.from('collection_logs').select('trip_id,status').in('trip_id', completedTripIds)
    : { data: [], error: null };
  if (completedLogsRes.error) throw new Error('Completed collection outcomes unavailable');
  const outcomesByTrip = new Map<string, { collected: number; missed: number; skipped: number }>();
  for (const log of completedLogsRes.data ?? []) {
    const counts = outcomesByTrip.get(log.trip_id) ?? { collected: 0, missed: 0, skipped: 0 };
    if (log.status === 'collected') counts.collected += 1;
    else if (log.status === 'missed') counts.missed += 1;
    else if (log.status === 'skipped') counts.skipped += 1;
    outcomesByTrip.set(log.trip_id, counts);
  }
  const completedTrips: AdminCompletedTripReport[] = completedTripRows.map(trip => {
    const assignment = assignmentMap.get(trip.assignment_id);
    const schedule = assignment ? scheduleMap.get(assignment.schedule_id) : undefined;
    const route = schedule ? routeMap.get(schedule.route_id) : undefined;
    const outcomes = outcomesByTrip.get(trip.id) ?? { collected: 0, missed: 0, skipped: 0 };
    return {
      id: trip.id,
      scheduleId: assignment?.schedule_id ?? '',
      started_at: trip.started_at,
      ended_at: trip.ended_at,
      collectorName: profileMap.get(trip.collector_id)?.full_name || 'Collector',
      truckNumber: truckMap.get(trip.truck_id)?.truck_number || 'Truck',
      routeName: route?.route_name ?? 'Collection Route',
      areaName: route ? areaMap.get(route.area_id) ?? 'Service Area' : 'Service Area',
      collectedCount: outcomes.collected,
      missedCount: outcomes.missed,
      skippedCount: outcomes.skipped,
    };
  });

  const tripStatusBySchedule = new Map<string, Database['public']['Enums']['trip_status']>();
  for (const trip of trips) {
    const scheduleId = assignmentMap.get(trip.assignment_id)?.schedule_id;
    if (scheduleId) tripStatusBySchedule.set(scheduleId, trip.status);
  }
  const pendingSchedules: AdminPendingScheduleReport[] = schedules.filter(schedule =>
    schedule.status === 'scheduled' && !['active', 'paused', 'completed'].includes(tripStatusBySchedule.get(schedule.id) ?? ''),
  ).map(schedule => {
    const assignment = (assignmentsRes.data ?? []).find(item => item.schedule_id === schedule.id);
    return {
      ...schedule,
      routeName: routeMap.get(schedule.route_id)?.route_name ?? 'Collection Route',
      areaName: areaMap.get(routeMap.get(schedule.route_id)?.area_id ?? '') ?? 'Service Area',
      collectorName: assignment ? profileMap.get(assignment.collector_id)?.full_name ?? 'Collector' : null,
    };
  });

  return {
    todayProgress: { completed, inProgress, pending },
    schedules,
    liveTrucks,
    profiles,
    residences,
    areas: areasRes.data ?? [],
    reports,
    collectionLogs,
    completedTrips,
    pendingSchedules,
  };
}

export async function updateReportStatus(
  client: Client,
  input: { reportId: string; status: Database['public']['Enums']['report_status']; resolvedBy: string },
): Promise<void> {
  const { error } = await client
    .from('reports')
    .update({ status: input.status, resolved_by: input.resolvedBy })
    .eq('id', input.reportId);
  if (error) throw new Error('Could not update report status.');
}

export async function approveUserAccount(
  client: Client,
  input: { userId: string; role: Role; status: Profile['status'] },
): Promise<AccountApprovalResult> {
  if (input.status !== 'active') {
    await provisionAccount(client, input.userId, input.role, input.status);
    return { emailSent: false };
  }
  return approveAccountAndNotify(client, { userId: input.userId, role: input.role });
}

// ─── Auto-populate Areas & Routes from registered pinned residences ──────────

function buildAutoAreaBoundary(points: [number, number][]): AreaRow['outline'] {
  let west = 180;
  let south = 90;
  let east = -180;
  let north = -90;
  for (const [lng, lat] of points) {
    west = Math.min(west, lng);
    east = Math.max(east, lng);
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  }
  const pad = 0.002;
  const minLng = Math.max(-180, west - pad);
  const maxLng = Math.min(180, east + pad);
  const minLat = Math.max(-90, south - pad);
  const maxLat = Math.min(90, north + pad);
  return {
    type: 'MultiPolygon',
    coordinates: [[
      [
        [minLng, minLat],
        [maxLng, minLat],
        [maxLng, maxLat],
        [minLng, maxLat],
        [minLng, minLat],
      ],
    ]],
  };
}

function buildNearestNeighborPath(points: [number, number][]): [number, number][] {
  if (points.length <= 1) return points;
  const remaining = [...points];
  const ordered: [number, number][] = [remaining.shift()!];
  while (remaining.length > 0) {
    const current = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dx = current[0] - remaining[i][0];
      const dy = current[1] - remaining[i][1];
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

export async function syncAreasAndRoutesFromResidences(
  client: Client,
): Promise<{ areasCreated: number; routesCreated: number }> {
  const [areasRes, routesRes, residencesRes] = await Promise.all([
    client.from('areas').select('id,name,city,province,description,is_active'),
    client.from('routes').select('id,area_id,barangays,is_active'),
    client.from('residences').select('id,resident_id,area_id,address,region,city,barangay,latitude,longitude'),
  ]);

  const readError = areasRes.error || routesRes.error || residencesRes.error;
  if (readError) throw new Error(`Could not read registered locations for area sync: ${readError.message}`);

  let areas = areasRes.data ?? [];
  const routes = routesRes.data ?? [];
  const pinnedResidences = (residencesRes.data ?? []).filter(isPinnedResidentLocation);
  if (pinnedResidences.length === 0) {
    return { areasCreated: 0, routesCreated: 0 };
  }

  const areaByKey = new Map<string, (typeof areas)[number]>();
  const areaByName = new Map<string, (typeof areas)[number]>();
  for (const a of areas) {
    const key = `${(a.province ?? '').trim().toLowerCase()}|${(a.city ?? '').trim().toLowerCase()}|${a.name.trim().toLowerCase()}`;
    areaByKey.set(key, a);
    areaByName.set(a.name.trim().toLowerCase(), a);
  }

  type Group = {
    region: string;
    city: string;
    barangay: string;
    points: [number, number][];
    residenceIds: string[];
    areaIds: Set<string>;
  };
  const groups = new Map<string, Group>();
  for (const res of pinnedResidences) {
    const barangay = res.barangay?.trim() || res.city?.trim() || res.address?.trim() || '';
    if (!barangay) continue;
    const region = res.region?.trim() ?? '';
    const city = res.city?.trim() ?? '';
    const key = `${region.toLowerCase()}|${city.toLowerCase()}|${barangay.toLowerCase()}`;
    const entry = groups.get(key) ?? { region, city, barangay, points: [], residenceIds: [], areaIds: new Set<string>() };
    entry.points.push([res.longitude, res.latitude]);
    entry.residenceIds.push(res.id);
    if (res.area_id) entry.areaIds.add(res.area_id);
    groups.set(key, entry);
  }

  let areasCreated = 0;
  let areasUpdated = 0;
  for (const [key, group] of groups.entries()) {
    let existing = areas.find(area => group.areaIds.has(area.id) &&
      area.description === 'Auto-populated from registered resident pickup locations') ??
      areaByKey.get(key) ?? areaByName.get(group.barangay.toLowerCase());
    if (existing) {
      if (existing.description === 'Auto-populated from registered resident pickup locations' &&
          (existing.name !== group.barangay || existing.city !== (group.city || null) || existing.province !== (group.region || null))) {
        const { error } = await client.from('areas').update({
          name: group.barangay,
          city: group.city || null,
          province: group.region || null,
          boundary: buildAutoAreaBoundary(group.points),
        }).eq('id', existing.id);
        if (error) throw new Error(`Could not update a registered service area: ${error.message}`);
        else areasUpdated += 1;
      }
      continue;
    }

    const { error } = await client.from('areas').insert({
      name: group.barangay,
      city: group.city || null,
      province: group.region || null,
      locality: null,
      description: 'Auto-populated from registered resident pickup locations',
      boundary: buildAutoAreaBoundary(group.points),
      is_active: true,
    });
    if (error) {
      throw new Error(`Could not create a service area from a registered residence: ${error.message}`);
    } else {
      areasCreated += 1;
    }
  }

  if (areasCreated > 0 || areasUpdated > 0) {
    const refreshed = await client.from('areas').select('id,name,city,province,description,is_active');
    if (!refreshed.error && refreshed.data) {
      areas = refreshed.data;
      areaByKey.clear();
      areaByName.clear();
      for (const a of areas) {
        const key = `${(a.province ?? '').trim().toLowerCase()}|${(a.city ?? '').trim().toLowerCase()}|${a.name.trim().toLowerCase()}`;
        areaByKey.set(key, a);
        areaByName.set(a.name.trim().toLowerCase(), a);
      }
    }
  }

  // Link any unlinked residences to their matching area_id (best-effort if RLS allows)
  for (const res of pinnedResidences) {
    if (res.area_id) continue;
    const barangay = res.barangay?.trim() || res.city?.trim() || res.address?.trim() || '';
    if (!barangay) continue;
    const key = `${(res.region ?? '').trim().toLowerCase()}|${(res.city ?? '').trim().toLowerCase()}|${barangay.toLowerCase()}`;
    const matched = areaByKey.get(key) ?? areaByName.get(barangay.toLowerCase());
    if (matched) {
      await client.from('residences').update({ area_id: matched.id }).eq('id', res.id);
    }
  }

  // Auto-create a default route for any active area with pinned residences that lacks a route
  let routesCreated = 0;
  for (const area of areas) {
    if (!area.is_active) continue;
    const areaNameLower = area.name.trim().toLowerCase();
    const hasRoute = routes.some(
      r =>
        r.area_id === area.id ||
        (r.barangays ?? []).some(b => b.trim().toLowerCase() === areaNameLower),
    );
    if (hasRoute) continue;

    const matchingPoints = pinnedResidences
      .filter(r => {
        const resLabel = (r.barangay?.trim() || r.city?.trim() || r.address?.trim() || '').toLowerCase();
        return r.area_id === area.id || resLabel === areaNameLower;
      })
      .map(r => [r.longitude, r.latitude] as [number, number]);

    if (matchingPoints.length === 0) continue;

    const route_path: RouteGeoJSON | null =
      matchingPoints.length >= 2
        ? { type: 'LineString', coordinates: buildNearestNeighborPath(matchingPoints) }
        : null;

    const { error } = await client.from('routes').insert({
      route_name: `${area.name} Route`,
      area_id: area.id,
      barangays: [area.name],
      route_path,
      is_active: true,
    });
    if (error) {
      console.warn('Auto-create route failed:', error.message);
    } else {
      routesCreated += 1;
    }
  }

  return { areasCreated, routesCreated };
}
