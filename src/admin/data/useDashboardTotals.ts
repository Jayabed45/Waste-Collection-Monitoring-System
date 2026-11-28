import { useCallback, useState } from 'react';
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
  return { totals, failed };
}
