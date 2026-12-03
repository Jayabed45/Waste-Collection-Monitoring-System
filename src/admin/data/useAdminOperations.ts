import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Role } from '@/backend/auth/auth.service';
import type { Database } from '@/backend/database.types';
import {
  approveUserAccount,
  fetchAdminOperations,
  updateReportStatus,
  type AdminOperations,
} from '@/backend/services/admin.service';
import { supabase } from '@/backend/supabase';
import { useAuthSession } from '@/features/auth/AuthSession';

const emptyOps: AdminOperations = {
  todayProgress: { completed: 0, inProgress: 0, pending: 0 },
  schedules: [],
  liveTrucks: [],
  profiles: [],
  residences: [],
  areas: [],
  reports: [],
  collectionLogs: [],
  completedTrips: [],
  pendingSchedules: [],
};

export function useAdminOperations() {
  const { profile } = useAuthSession();
  const [data, setData] = useState<AdminOperations>(emptyOps);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!supabase) {
      setLoading(false);
      setFailed(true);
      setLoadError('Supabase connection settings are missing.');
      return;
    }
    if (!silent) setLoading(true);
    try {
      setData(await fetchAdminOperations(supabase));
      setFailed(false);
      setLoadError('');
    } catch (error) {
      setFailed(true);
      setLoadError(error instanceof Error ? error.message : 'Admin operational data unavailable.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channelId = `admin-operations-sync-${Math.random().toString(36).slice(2, 9)}`;
    const channel = client
      .channel(channelId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        void load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedules' }, () => {
        void load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => {
        void load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        void load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'residences' }, () => {
        void load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_logs' }, () => {
        void load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'truck_locations' }, () => {
        void load(true);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_trips' }, () => {
        void load(true);
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [load]);

  async function setUserAccess(userId: string, role: Role, status: Database['public']['Enums']['account_status']) {
    if (!supabase) throw new Error('Supabase connection missing.');
    const result = await approveUserAccount(supabase, { userId, role, status });
    await load();
    return result;
  }

  async function changeReportStatus(reportId: string, status: Database['public']['Enums']['report_status']) {
    if (!supabase || !profile) throw new Error('Sign in as administrator.');
    await updateReportStatus(supabase, { reportId, status, resolvedBy: profile.id });
    await load();
  }

  return { ...data, loading, failed, loadError, reload: load, setUserAccess, changeReportStatus };
}
