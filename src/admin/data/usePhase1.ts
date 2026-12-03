/**
 * usePhase1 — unified hook that drives all Phase 1 management screens.
 * Exposes full Create, Read, Update, Delete actions across collectors,
 * trucks, barangays/areas, routes, schedules, and assignments.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import {
  createArea,
  createAssignment,
  createRoute,
  createSchedule,
  createTruck,
  deleteArea,
  deleteAssignment,
  deleteRoute,
  deleteSchedule,
  deleteTruck,
  demoteCollector,
  fetchAreas,
  fetchAssignments,
  fetchCollectors,
  fetchRoutes,
  fetchTrucks,
  inviteCollectorByEmail,
  syncAreasAndRoutesFromResidences,
  toggleAreaActive,
  toggleRouteActive,
  updateArea,
  updateAssignment,
  updateCollectorStatus,
  updateRoute,
  updateSchedule,
  updateScheduleStatus,
  updateTruck,
  updateTruckStatus,
  type AreaInput,
  type AreaRow,
  type AssignmentFull,
  type AssignmentInput,
  type CollectorProfile,
  type RouteInput,
  type RouteWithArea,
  type ScheduleInput,
  type TruckInput,
  type TruckRow,
} from '@/backend/services/admin.service';
import { supabase } from '@/backend/supabase';
import type { Database } from '@/backend/database.types';
import { useAuthSession } from '@/features/auth/AuthSession';

type LoadTarget = 'collectors' | 'trucks' | 'areas' | 'routes' | 'assignments' | 'all';

export function usePhase1(scope: LoadTarget = 'all') {
  const { profile } = useAuthSession();

  const [collectors, setCollectors] = useState<CollectorProfile[]>([]);
  const [trucks, setTrucks] = useState<TruckRow[]>([]);
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [routes, setRoutes] = useState<RouteWithArea[]>([]);
  const [assignments, setAssignments] = useState<AssignmentFull[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const [loadError, setLoadError] = useState('');
  const syncingRef = useRef(false);

  const load = useCallback(async (target: LoadTarget = scope) => {
    if (scope !== 'all' && target !== scope) return;
    if (!supabase) {
      setFailed(true);
      setLoadError('Supabase connection settings are missing.');
      return;
    }
    setLoading(true);
    try {
      const all = target === 'all';
      if ((all || target === 'areas' || target === 'routes') && !syncingRef.current) {
        syncingRef.current = true;
        try {
          await syncAreasAndRoutesFromResidences(supabase);
        } finally {
          syncingRef.current = false;
        }
      }
      await Promise.all([
        all || target === 'collectors' ? fetchCollectors(supabase).then(setCollectors) : Promise.resolve(),
        all || target === 'trucks' ? fetchTrucks(supabase).then(setTrucks) : Promise.resolve(),
        all || target === 'areas' ? fetchAreas(supabase).then(setAreas) : Promise.resolve(),
        all || target === 'routes' ? fetchRoutes(supabase).then(setRoutes) : Promise.resolve(),
        all || target === 'assignments' ? fetchAssignments(supabase).then(setAssignments) : Promise.resolve(),
      ]);
      setFailed(false);
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Request failed.');
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channelId = `admin-phase1-sync-${Math.random().toString(36).slice(2, 9)}`;
    const channel = client
      .channel(channelId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void load('collectors');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trucks' }, () => {
        void load('trucks');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'areas' }, () => {
        void load('areas');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'routes' }, () => {
        void load('routes');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => {
        void load('routes');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => {
        void load('assignments');
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'residences' }, () => {
        void load('areas');
        void load('routes');
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [load]);

  // ── Collector actions ────────────────────────────────────────────────────
  async function inviteCollector(input: { fullName: string; email: string; password?: string }) {
    if (!supabase) throw new Error('No connection.');
    const credentials = await inviteCollectorByEmail(supabase, input);
    await load('collectors');
    return credentials;
  }

  async function setCollectorStatus(
    userId: string,
    status: Database['public']['Enums']['account_status'],
  ) {
    if (!supabase) throw new Error('No connection.');
    await updateCollectorStatus(supabase, { userId, status });
    setCollectors(prev => prev.map(c => (c.id === userId ? { ...c, status } : c)));
    await load('collectors');
  }

  async function removeCollector(userId: string) {
    if (!supabase) throw new Error('No connection.');
    await demoteCollector(supabase, userId);
    setCollectors(prev => prev.filter(c => c.id !== userId));
    await load('collectors');
  }

  // ── Truck actions ────────────────────────────────────────────────────────
  async function addTruck(input: TruckInput) {
    if (!supabase) throw new Error('No connection.');
    await createTruck(supabase, input);
    await load('trucks');
  }

  async function editTruck(
    truckId: string,
    input: TruckInput & { status: Database['public']['Enums']['truck_status'] },
  ) {
    if (!supabase) throw new Error('No connection.');
    await updateTruck(supabase, { truckId, ...input });
    await load('trucks');
  }

  async function setTruckStatus(truckId: string, status: Database['public']['Enums']['truck_status']) {
    if (!supabase) throw new Error('No connection.');
    await updateTruckStatus(supabase, { truckId, status });
    await load('trucks');
  }

  async function removeTruck(truckId: string) {
    if (!supabase) throw new Error('No connection.');
    await deleteTruck(supabase, truckId);
    await load('trucks');
  }

  // ── Area actions ─────────────────────────────────────────────────────────
  async function addArea(input: AreaInput) {
    if (!supabase || !profile) throw new Error('Sign in as administrator.');
    await createArea(supabase, { ...input, created_by: profile.id });
    await load('areas');
  }

  async function editArea(areaId: string, input: AreaInput & { is_active: boolean }) {
    if (!supabase) throw new Error('No connection.');
    await updateArea(supabase, { areaId, ...input });
    await load('areas');
  }

  async function setAreaActive(areaId: string, isActive: boolean) {
    if (!supabase) throw new Error('No connection.');
    await toggleAreaActive(supabase, { areaId, isActive });
    await load('areas');
  }

  async function removeArea(areaId: string) {
    if (!supabase) throw new Error('No connection.');
    await deleteArea(supabase, areaId);
    await load('areas');
  }

  // ── Route actions ────────────────────────────────────────────────────────
  async function addRoute(input: RouteInput) {
    if (!supabase) throw new Error('No connection.');
    await createRoute(supabase, { ...input, created_by: profile?.id ?? null });
    await load('routes');
  }

  async function editRoute(routeId: string, input: RouteInput & { is_active: boolean }) {
    if (!supabase) throw new Error('No connection.');
    await updateRoute(supabase, { routeId, ...input });
    await load('routes');
  }

  async function setRouteActive(routeId: string, isActive: boolean) {
    if (!supabase) throw new Error('No connection.');
    await toggleRouteActive(supabase, { routeId, isActive });
    await load('routes');
  }

  async function removeRoute(routeId: string) {
    if (!supabase) throw new Error('No connection.');
    await deleteRoute(supabase, routeId);
    await load('routes');
  }

  // ── Schedule actions ─────────────────────────────────────────────────────
  async function addSchedule(input: Omit<ScheduleInput, 'created_by'>) {
    if (!supabase || !profile) throw new Error('Sign in as administrator.');
    return createSchedule(supabase, { ...input, created_by: profile.id });
  }

  async function editSchedule(
    scheduleId: string,
    input: Omit<ScheduleInput, 'created_by'> & {
      status: Database['public']['Enums']['schedule_status'];
    },
  ) {
    if (!supabase) throw new Error('No connection.');
    await updateSchedule(supabase, { scheduleId, ...input });
  }

  async function setScheduleStatus(
    scheduleId: string,
    status: Database['public']['Enums']['schedule_status'],
  ) {
    if (!supabase) throw new Error('No connection.');
    await updateScheduleStatus(supabase, { scheduleId, status });
  }

  async function removeSchedule(scheduleId: string) {
    if (!supabase) throw new Error('No connection.');
    await deleteSchedule(supabase, scheduleId);
  }

  // ── Assignment actions ───────────────────────────────────────────────────
  async function addAssignment(input: Omit<AssignmentInput, 'assigned_by'>) {
    if (!supabase || !profile) throw new Error('Sign in as administrator.');
    await createAssignment(supabase, { ...input, assigned_by: profile.id });
    await load('assignments');
  }

  async function editAssignment(
    assignmentId: string,
    input: Omit<AssignmentInput, 'assigned_by'>,
  ) {
    if (!supabase || !profile) throw new Error('Sign in as administrator.');
    await updateAssignment(supabase, { assignmentId, ...input, assigned_by: profile.id });
    await load('assignments');
  }

  async function removeAssignment(assignmentId: string) {
    if (!supabase) throw new Error('No connection.');
    await deleteAssignment(supabase, assignmentId);
    setAssignments(prev => prev.filter(a => a.id !== assignmentId));
    await load('assignments');
  }

  return {
    collectors,
    trucks,
    areas,
    routes,
    assignments,
    loading,
    failed,
    loadError,
    reload: load,
    inviteCollector,
    setCollectorStatus,
    removeCollector,
    addTruck,
    editTruck,
    setTruckStatus,
    removeTruck,
    addArea,
    editArea,
    setAreaActive,
    removeArea,
    addRoute,
    editRoute,
    setRouteActive,
    removeRoute,
    addSchedule,
    editSchedule,
    setScheduleStatus,
    removeSchedule,
    addAssignment,
    editAssignment,
    removeAssignment,
  };
}
