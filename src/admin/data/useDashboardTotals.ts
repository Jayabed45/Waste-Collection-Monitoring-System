import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { fetchDashboardTotals, type DashboardTotals } from '@/backend/services/admin.service';
import { supabase } from '@/backend/supabase';

export function useDashboardTotals() {
  const [totals, setTotals] = useState<DashboardTotals | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let current = true;
      async function load() {
        try {
          if (!supabase) throw new Error('Missing connection');
          const data = await fetchDashboardTotals(supabase);
          if (current) {
            setTotals(data);
            setFailed(false);
          }
        } catch {
          if (current) {
            setTotals(null);
            setFailed(true);
          }
        }
      }
      void load();
      return () => {
        current = false;
      };
    }, []),
  );

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const refresh = () => {
      void fetchDashboardTotals(client).then(setTotals).catch(() => setFailed(true));
    };
    const channel = client
      .channel(`dashboard-totals-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'residences' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'areas' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'routes' }, refresh)
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, []);
  return { totals, failed };
}
