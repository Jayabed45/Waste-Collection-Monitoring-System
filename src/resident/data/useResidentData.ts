import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  distanceFromHomeKm,
  estimateArrivalMinutes,
  fetchResidentSnapshot,
  formatDistance,
  nearestTruckLocation,
  upsertResidentLocation,
  deleteResidentLocation,
  type ResidentScheduleItem,
  type ResidentSnapshot,
} from '@/backend/services/resident.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';

export { distanceFromHomeKm, estimateArrivalMinutes, formatDistance, nearestTruckLocation, type ResidentScheduleItem };

const emptyData: ResidentSnapshot = {
  residence: null,
  area: null,
  areas: [],
  routes: [],
  schedules: [],
  activeTrips: [],
  truckLocations: [],
  collectionLogs: [],
  announcements: [],
};

export function useResidentData() {
  const { profile } = useAuthSession();
  const [data, setData] = useState<ResidentSnapshot>(emptyData);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!supabase || !profile) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      setData(await fetchResidentSnapshot(supabase, profile.id));
      setFailed(false);
    } catch {
      setFailed(true);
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
    const channelId = `resident-sync-${profile.id.slice(0, 8)}-${Math.random().toString(36).slice(2, 8)}`;
    const channel = client
      .channel(channelId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'truck_locations' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_trips' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_logs' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => {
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

  async function saveResidence(
    areaId: string | null,
    address: string,
    latitude: number,
    longitude: number,
    place?: { region?: string | null; city?: string | null; barangay?: string | null },
  ) {
    if (!supabase || !profile) throw new Error('Sign in again to update your home location.');
    await upsertResidentLocation(supabase, {
      residentId: profile.id,
      residenceId: data.residence?.id ?? null,
      areaId,
      address,
      region: place?.region ?? null,
      city: place?.city ?? null,
      barangay: place?.barangay ?? null,
      latitude,
      longitude,
    });
    await load(true);
  }

  async function removeResidence() {
    if (!supabase || !profile) throw new Error('Sign in again to remove your home location.');
    if (!data.residence?.id) throw new Error('No registered location to remove.');
    await deleteResidentLocation(supabase, data.residence.id);
    await load(true);
  }

  return { ...data, loading, failed, reload: load, saveResidence, removeResidence };
}
