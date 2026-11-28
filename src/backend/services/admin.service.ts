import type { SupabaseClient } from '@supabase/supabase-js';
import { inviteAccount, provisionAccount, type Profile, type Role } from '../auth/auth.service';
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
  if (error) throw new Error('Could not load collectors.');
  return (data ?? []) as CollectorProfile[];
}

export async function updateCollectorStatus(
  client: Client,
  input: { userId: string; status: Database['public']['Enums']['account_status'] },
): Promise<void> {
  await provisionAccount(client, input.userId, 'collector', input.status);
}

export async function inviteCollectorByEmail(client: Client, email: string): Promise<void> {
  const userId = await inviteAccount(client, email.trim());
  await provisionAccount(client, userId, 'collector', 'active');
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
  if (error) throw new Error('Could not load trucks.');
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
};

export async function fetchAreas(client: Client): Promise<AreaRow[]> {
  const { data, error } = await client.from('areas')
    .select('id,name,city,province,locality,description,is_active,created_at,outline:area_outline')
    .order('name').order('city').overrideTypes<AreaRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data ?? [];
}

function areaDetails(input: AreaInput) {
  return {
    name: input.name.trim(), city: input.city.trim(), province: input.province.trim() || null,
    locality: input.locality.trim() || null, description: input.description?.trim() || null,
  };
}

export async function createArea(client: Client, input: AreaInput): Promise<void> {
  if (!input.boundary) throw new Error('Draw the service area boundary.');
  const { error } = await client.from('areas').insert({ ...areaDetails(input), boundary: input.boundary });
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
  barangays?: string[];
  route_path?: RouteGeoJSON | null;
};
export type RouteWithArea = RouteRow & { areaName: string; geojson?: RouteGeoJSON | null };

export async function fetchRoutes(client: Client): Promise<RouteWithArea[]> {
  const [routesWithGeo, areasRes] = await Promise.all([
    client.from('routes').select('*, geojson:route_geojson').order('route_name', { ascending: true }),
    client.from('areas').select('id,name'),
  ]);
  let rows = routesWithGeo.data as (RouteRow & { geojson?: RouteGeoJSON | null })[] | null;
  if (routesWithGeo.error) {
    const fallback = await client.from('routes').select('*').order('route_name', { ascending: true });
    if (fallback.error) throw new Error('Could not load routes.');
    rows = fallback.data;
  }
  const areaMap = new Map((areasRes.data ?? []).map(a => [a.id, a.name]));
  return (rows ?? []).map(r => ({ ...r, areaName: areaMap.get(r.area_id) ?? 'Unknown' }));
}

export async function createRoute(client: Client, input: RouteInput): Promise<void> {
  const payload: Tables['routes']['Insert'] = {
    route_name: input.route_name.trim(),
    area_id: input.area_id,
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
  const { error } = await client.from('routes').delete().eq('id', routeId);
  if (error) throw new Error('Could not delete route. Remove its schedules first.');
}

// ─── Phase 1 Schedule management ─────────────────────────────────────────────

export type ScheduleInput = {
  route_id: string;
  collection_date: string; // 'YYYY-MM-DD'
  start_time: string;      // 'HH:MM'
  end_time: string;        // 'HH:MM'
  waste_type: string;
  created_by: string;
};

export async function createSchedule(client: Client, input: ScheduleInput): Promise<void> {
  const { error } = await client.from('schedules').insert({
    route_id: input.route_id,
    collection_date: input.collection_date,
    start_time: input.start_time,
    end_time: input.end_time,
    waste_type: input.waste_type.trim(),
    created_by: input.created_by,
  });
  if (error) throw new Error(error.message ?? 'Could not create schedule. Check for duplicates.');
}

export async function updateSchedule(
  client: Client,
  input: {
    scheduleId: string;
    route_id: string;
    collection_date: string;
    start_time: string;
    end_time: string;
    waste_type: string;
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
      waste_type: input.waste_type.trim(),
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
  wasteType: string;
  scheduleStatus: Database['public']['Enums']['schedule_status'];
  tripStatus: Database['public']['Enums']['trip_status'] | null;
};

export async function fetchAssignments(client: Client): Promise<AssignmentFull[]> {
  const [assignRes, schedulesRes, routesRes, trucksRes, profilesRes, tripsRes] = await Promise.all([
    client.from('assignments').select('*').order('assigned_at', { ascending: false }).limit(50),
    client.from('schedules').select('id,route_id,collection_date,start_time,end_time,waste_type,status'),
    client.from('routes').select('id,route_name'),
    client.from('trucks').select('id,truck_number'),
    client.from('profiles').select('id,full_name').eq('role', 'collector'),
    client.from('collection_trips').select('assignment_id,status'),
  ]);
  if (assignRes.error) throw new Error('Could not load assignments.');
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
      wasteType: sched?.waste_type ?? '—',
      scheduleStatus: sched?.status ?? 'scheduled',
      tripStatus: tripMap.get(a.id) ?? null,
    };
  });
}

export async function createAssignment(client: Client, input: AssignmentInput): Promise<void> {
  const { error } = await client.from('assignments').insert({
    collector_id: input.collector_id,
    truck_id: input.truck_id,
    schedule_id: input.schedule_id,
    assigned_by: input.assigned_by,
  });
  if (error) throw new Error(error.message ?? 'Could not create assignment. Check for conflicts.');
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
  const { error } = await client
    .from('assignments')
    .update({
      collector_id: input.collector_id,
      truck_id: input.truck_id,
      schedule_id: input.schedule_id,
      assigned_by: input.assigned_by,
    })
    .eq('id', input.assignmentId);
  if (error) throw new Error(error.message ?? 'Could not update assignment. Check for conflicts.');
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

export type AdminTruckLive = Tables['truck_locations']['Row'] & {
  truckNumber: string;
  plateNumber: string;
};

export type AdminReportItem = Tables['reports']['Row'] & {
  reporterName: string;
  reporterRole: Role | null;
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
};

export async function fetchDashboardTotals(client: Client): Promise<DashboardTotals> {
  const { data, error } = await client.rpc('dashboard_totals').single<DashboardTotals>();
  if (error || !data) throw new Error('Totals unavailable');
  return data;
}

export async function fetchAdminOperations(client: Client): Promise<AdminOperations> {
  const [schedulesRes, routesRes, areasRes, tripsRes, locationsRes, trucksRes, profilesRes, residencesRes, reportsRes] =
    await Promise.all([
      client.from('schedules').select('*').order('collection_date', { ascending: true }).limit(20),
      client.from('routes').select('*').order('route_name', { ascending: true }),
      client.from('areas').select('*').order('name', { ascending: true }),
      client.from('collection_trips').select('*').order('started_at', { ascending: false }).limit(30),
      client.from('truck_locations').select('*').order('updated_at', { ascending: false }),
      client.from('trucks').select('*'),
      client.from('profiles').select('*').order('created_at', { ascending: false }),
      client.from('residences').select('*').order('created_at', { ascending: false }),
      client.from('reports').select('*').order('created_at', { ascending: false }).limit(30),
    ]);

  if (profilesRes.error || schedulesRes.error || reportsRes.error) {
    throw new Error('Admin operational data unavailable');
  }

  const areaMap = new Map((areasRes.data ?? []).map(a => [a.id, a.name]));
  const routeMap = new Map((routesRes.data ?? []).map(r => [r.id, r]));
  const truckMap = new Map((trucksRes.data ?? []).map(t => [t.id, t]));
  const profiles = profilesRes.data ?? [];
  const profileMap = new Map(profiles.map(p => [p.id, p]));

  const todayIso = new Date().toISOString().slice(0, 10);
  const trips = tripsRes.data ?? [];
  const todaysTrips = trips.filter(t => t.started_at.slice(0, 10) === todayIso);
  const schedulesRaw = schedulesRes.data ?? [];
  const todaysSchedules = schedulesRaw.filter(s => s.collection_date === todayIso);

  const completed = todaysTrips.filter(t => t.status === 'completed').length;
  const inProgress = todaysTrips.filter(t => t.status === 'active' || t.status === 'paused').length;
  const pending = Math.max(0, todaysSchedules.filter(s => s.status === 'scheduled').length - completed - inProgress);

  const schedules: AdminScheduleRow[] = schedulesRaw.map(item => {
    const route = routeMap.get(item.route_id);
    return {
      ...item,
      routeName: route?.route_name ?? 'Route',
      areaName: route ? (areaMap.get(route.area_id) ?? 'Service Area') : 'Service Area',
    };
  });

  const liveTrucks: AdminTruckLive[] = (locationsRes.data ?? []).map(loc => {
    const truck = truckMap.get(loc.truck_id);
    return {
      ...loc,
      truckNumber: truck?.truck_number ?? 'Truck',
      plateNumber: truck?.plate_number ?? '—',
    };
  });

  const residences: AdminResidenceItem[] = (residencesRes.data ?? []).map(res => ({
    ...res,
    residentName: profileMap.get(res.resident_id)?.full_name || 'Resident',
    areaName: areaMap.get(res.area_id ?? '') ?? 'Service Area',
  }));

  const reports: AdminReportItem[] = (reportsRes.data ?? []).map(rep => {
    const reporter = profileMap.get(rep.reported_by);
    return {
      ...rep,
      reporterName: reporter?.full_name || 'User',
      reporterRole: reporter?.role ?? null,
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
): Promise<void> {
  await provisionAccount(client, input.userId, input.role, input.status);
}
