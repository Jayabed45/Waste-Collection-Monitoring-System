import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Database } from '@/backend/database.types';
import {
  fetchCollectorSnapshot,
  publishTruckLocation,
  recordStopLog,
  startCollectionTrip,
  updateCollectionTripStatus,
  type CollectorAssignment,
  type CollectorSnapshot,
} from '@/backend/services/collector.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';

export type { CollectorAssignment };

const emptyData: CollectorSnapshot = {
  assignments: [],
  trips: [],
  logs: [],
  truckLocations: [],
  residences: [],
  announcements: [],
  activeTrip: null,
  primaryTruck: null,
};

export function useCollectorData() {
  const { profile } = useAuthSession();
  const [data, setData] = useState<CollectorSnapshot>(emptyData);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!supabase || !profile) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      setData(await fetchCollectorSnapshot(supabase, profile.id));
      setFailed(false);
      setLoadError('');
    } catch (error) {
      setFailed(true);
      setLoadError(error instanceof Error ? error.message : 'Collector data unavailable.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const client = supabase;
    if (!client || !profile) return;
    const channelId = `collector-sync-${profile.id.slice(0, 8)}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = client
      .channel(channelId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_trips' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'truck_locations' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_logs' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, () => {
        void load(true);
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [load, profile]);

  async function startTrip(assignmentId: string, truckId: string) {
    if (!supabase || !profile) throw new Error('Sign in again to start collection.');
    const trip = await startCollectionTrip(supabase, { assignmentId, collectorId: profile.id, truckId });
    await load(true);
    return trip;
  }

  async function setTripStatus(tripId: string, status: 'active' | 'paused' | 'completed') {
    if (!supabase) throw new Error('Supabase connection missing.');
    const trip = await updateCollectionTripStatus(supabase, tripId, status);
    await load(true);
    return trip;
  }

  async function sendGpsPing(input: {
    truckId: string;
    tripId: string;
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    speed?: number | null;
    heading?: number | null;
  }) {
    if (!supabase) throw new Error('Supabase connection missing.');
    const location = await publishTruckLocation(supabase, input);
    setData(prev => ({
      ...prev,
      truckLocations: [
        location,
        ...prev.truckLocations.filter(loc => loc.truck_id !== location.truck_id),
      ],
    }));
    return location;
  }

  async function logStop(input: {
    tripId: string;
    residenceId: string;
    status: Database['public']['Enums']['log_status'];
    remarks?: string;
  }) {
    if (!supabase) throw new Error('Supabase connection missing.');
    const row = await recordStopLog(supabase, input);
    await load(true);
    return row;
  }

  return { ...data, loading, failed, loadError, reload: load, startTrip, setTripStatus, sendGpsPing, logStop };
}
